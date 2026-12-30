import type { ScreenLayout, Show } from "@/db/schema";
import type { Result } from "@/lib/result";
import type { CurrentUser, DrizzleD1WithSchema } from "@/types";
import { and, asc, eq, gt, isNull, lt, lte, ne, or, sql } from "drizzle-orm";

import {
  bookings,
  bookingSeats,
  movies,
  screens,
  shows,
  theatres,
} from "@/db/schema";
import { isConstraintError, tryCatch } from "@/lib/result";

/** Everything the seat map needs about a show, apart from who is sitting where. */
export const getShow = async (db: DrizzleD1WithSchema, id: number) =>
  await tryCatch(async () => {
    const [row] = await db
      .select({ show: shows, movie: movies, screen: screens, theatre: theatres })
      .from(shows)
      .innerJoin(movies, eq(movies.id, shows.movieId))
      .innerJoin(screens, eq(screens.id, shows.screenId))
      .innerJoin(theatres, eq(theatres.id, screens.theatreId))
      .where(eq(shows.id, id))
      .limit(1);
    return row ?? null;
  });

/** Seats nobody else can have: paid for, or inside a hold that has not run out. */
export const listTakenSeats = async (
  db: DrizzleD1WithSchema,
  showId: number,
): Promise<Result<{ number: number; row: string }[]>> =>
  await tryCatch(async () =>
    await db
      .select({ row: bookingSeats.row, number: bookingSeats.number })
      .from(bookingSeats)
      .innerJoin(bookings, eq(bookings.id, bookingSeats.bookingId))
      .where(
        and(
          eq(bookingSeats.showId, showId),
          // Literal, not a bound parameter: SQLite only uses a partial index when it can
          // see that the query implies the index's own WHERE.
          sql`${bookingSeats.active} = 1`,
          or(eq(bookings.status, "confirmed"), gt(bookings.expiresAt, new Date())),
        ),
      ));

const seatCount = (layout: ScreenLayout) =>
  layout.rows.reduce(
    (total, row) => total + row.blocks.reduce((sum, block) => sum + block, 0),
    0,
  );

/** Upcoming shows on the caller's screens, with what each has sold. */
// ponytail: capped at 200 shows, page by date once a chain schedules more than that ahead.
export const listManagedShows = async (db: DrizzleD1WithSchema, viewer: CurrentUser) =>
  await tryCatch(async () => {
    const rows = await db
      .select({
        id: shows.id,
        startsAt: shows.startsAt,
        endsAt: shows.endsAt,
        movieTitle: movies.title,
        screenName: screens.name,
        theatreName: theatres.name,
        layout: screens.layout,
        // Correlated, so each show is one lookup on the (show_id, status) index.
        revenue: sql<number>`(
          select coalesce(sum(b.total_amount), 0) from ${bookings} b
          where b.show_id = "shows"."id" and b.status = 'confirmed'
        )`,
        seatsSold: sql<number>`(
          select count(*) from ${bookings} b
          join ${bookingSeats} s on s.booking_id = b.id
          where b.show_id = "shows"."id" and b.status = 'confirmed'
        )`,
      })
      .from(shows)
      .innerJoin(movies, eq(movies.id, shows.movieId))
      .innerJoin(screens, eq(screens.id, shows.screenId))
      .innerJoin(theatres, eq(theatres.id, screens.theatreId))
      .where(
        and(
          gt(shows.endsAt, new Date()),
          viewer.role === "admin" ? undefined : eq(theatres.managerId, viewer.id),
        ),
      )
      .orderBy(asc(shows.startsAt))
      .limit(200);

    return rows.map(({ layout, ...row }) => ({ ...row, capacity: seatCount(layout) }));
  });

/** The two rows a new show depends on. Either may be missing. */
export const getShowParents = async (
  db: DrizzleD1WithSchema,
  movieId: number,
  screenId: number,
) =>
  await tryCatch(async () => {
    const [[movie], [screen]] = await Promise.all([
      db
        .select({ runtimeMinutes: movies.runtimeMinutes })
        .from(movies)
        .where(eq(movies.id, movieId))
        .limit(1),
      db
        .select({ managerId: theatres.managerId })
        .from(screens)
        .innerJoin(theatres, eq(theatres.id, screens.theatreId))
        .where(eq(screens.id, screenId))
        .limit(1),
    ]);
    return { movie: movie ?? null, screen: screen ?? null };
  });

/** `null` when the screen is already in use at that time. */
// ponytail: check then insert, so two simultaneous saves for one screen could overlap; move
// the check into an INSERT ... SELECT WHERE NOT EXISTS if several people schedule at once.
export const createShow = async (
  db: DrizzleD1WithSchema,
  values: Omit<Show, "createdAt" | "id" | "updatedAt">,
): Promise<Result<null | Show>> =>
  await tryCatch(async () => {
    const [clash] = await db
      .select({ id: shows.id })
      .from(shows)
      .where(
        and(
          eq(shows.screenId, values.screenId),
          lt(shows.startsAt, values.endsAt),
          gt(shows.endsAt, values.startsAt),
        ),
      )
      .limit(1);
    if (clash)
      return null;

    const [created] = await db.insert(shows).values(values).returning();
    if (!created)
      throw new Error("Insert returned no row");
    return created;
  });

/**
 * `false` when tickets have been issued. The foreign key decides that, not a prior count,
 * so a booking that lands mid-delete still wins. Holds that were never paid are cleared first,
 * since one of those should not pin a show in place forever.
 */
export const deleteShow = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<boolean>> => {
  const { error } = await tryCatch(async () =>
    await db.batch([
      db
        .delete(bookings)
        .where(
          and(
            eq(bookings.showId, id),
            isNull(bookings.paidAt),
            or(ne(bookings.status, "held"), lte(bookings.expiresAt, new Date())),
          ),
        ),
      db.delete(shows).where(eq(shows.id, id)),
    ]));

  if (!error)
    return { data: true, error: null };
  return isConstraintError(error, "FOREIGN KEY")
    ? { data: false, error: null }
    : { data: null, error };
};
