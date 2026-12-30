import type { SQL } from "drizzle-orm";
import type { Result } from "@/lib/result";
import type { DrizzleD1WithSchema } from "@/types";
import { and, asc, desc, eq, gt, inArray, isNull, lte, or, sql } from "drizzle-orm";

import {
  bookings,
  bookingSeats,
  movies,
  screens,
  shows,
  theatres,
} from "@/db/schema";
import { isConstraintError, tryCatch } from "@/lib/result";

const HOLD_MS = 8 * 60 * 1000;

/** No 0/O or 1/I/L: the code gets read off a phone and typed by gate staff. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** 31^10 possibilities. Rejection sampling keeps every character equally likely. */
const createCode = () => {
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = "";
  while (code.length < 10) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < limit && code.length < 10)
        code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
    }
  }
  return code;
};

export type PricedSeat = { number: number; price: number; row: string };

/**
 * Bookings with everything a ticket prints. Two queries however many rows match; the
 * limit of 50 also keeps the `IN` list under D1's 100 bound parameters.
 */
const findBookings = async (db: DrizzleD1WithSchema, where: SQL | undefined) => {
  const rows = await db
    .select({
      booking: bookings,
      show: { id: shows.id, startsAt: shows.startsAt },
      movie: {
        id: movies.id,
        title: movies.title,
        certificate: movies.certificate,
        runtimeMinutes: movies.runtimeMinutes,
        scene: movies.scene,
        posterUrl: movies.posterUrl,
      },
      screen: { name: screens.name, format: screens.format },
      theatre: {
        id: theatres.id,
        name: theatres.name,
        city: theatres.city,
        address: theatres.address,
      },
      managerId: theatres.managerId,
    })
    .from(bookings)
    .innerJoin(shows, eq(shows.id, bookings.showId))
    .innerJoin(movies, eq(movies.id, shows.movieId))
    .innerJoin(screens, eq(screens.id, shows.screenId))
    .innerJoin(theatres, eq(theatres.id, screens.theatreId))
    .where(where)
    .orderBy(desc(bookings.createdAt), desc(bookings.id))
    .limit(50);

  if (rows.length === 0)
    return [];

  const seats = await db
    .select({
      bookingId: bookingSeats.bookingId,
      row: bookingSeats.row,
      number: bookingSeats.number,
      price: bookingSeats.price,
    })
    .from(bookingSeats)
    .where(inArray(bookingSeats.bookingId, rows.map(({ booking }) => booking.id)))
    .orderBy(asc(bookingSeats.row), asc(bookingSeats.number));

  const now = Date.now();

  return rows.map(({ booking, managerId, ...rest }) => ({
    managerId,
    booking: {
      ...booking,
      // Nothing sweeps expired holds on a timer; the next person to want the seats does.
      // Until then the row still says "held", which would be a lie to its owner.
      status:
        booking.status === "held" && booking.expiresAt.getTime() <= now
          ? ("expired" as const)
          : booking.status,
      ...rest,
      seats: seats
        .filter(seat => seat.bookingId === booking.id)
        .map(({ bookingId: _, ...seat }) => seat),
    },
  }));
};

// ponytail: newest 50 only, add paging when someone has more tickets than that.
export const listBookings = async (db: DrizzleD1WithSchema, userId: number) =>
  await tryCatch(async () => {
    const rows = await findBookings(db, eq(bookings.userId, userId));
    return rows.map(({ booking }) => booking);
  });

export const getBooking = async (
  db: DrizzleD1WithSchema,
  key: { code: string } | { id: number },
) =>
  await tryCatch(async () => {
    const [row] = await findBookings(
      db,
      "id" in key ? eq(bookings.id, key.id) : eq(bookings.code, key.code),
    );
    return row ?? null;
  });

/**
 * Holds seats, or returns `null` if any of them has just gone.
 *
 * One D1 batch, which is one transaction: retire this show's stale holds (and the caller's
 * own earlier one, so changing your mind does not lock you out of your own seats), then
 * claim the new seats. If the unique index rejects a single seat, everything rolls back,
 * so nobody ends up with half a row or loses the hold they already had.
 */
export const holdSeats = async (
  db: DrizzleD1WithSchema,
  options: { seats: PricedSeat[]; showId: number; userId: number },
): Promise<Result<null | number>> => {
  const { seats, showId, userId } = options;
  const code = createCode();
  const now = Date.now();

  const { data, error } = await tryCatch(async () => {
    const [, , [created]] = await db.batch([
      db
        .update(bookings)
        .set({ status: "expired" })
        .where(
          and(
            eq(bookings.showId, showId),
            eq(bookings.status, "held"),
            or(lte(bookings.expiresAt, new Date(now)), eq(bookings.userId, userId)),
          ),
        ),
      db
        .update(bookingSeats)
        .set({ active: false })
        .where(
          and(
            eq(bookingSeats.showId, showId),
            sql`${bookingSeats.active} = 1`,
            inArray(
              bookingSeats.bookingId,
              db
                .select({ id: bookings.id })
                .from(bookings)
                .where(and(eq(bookings.showId, showId), eq(bookings.status, "expired"))),
            ),
          ),
        ),
      db
        .insert(bookings)
        .values({
          code,
          userId,
          showId,
          status: "held",
          totalAmount: seats.reduce((sum, seat) => sum + seat.price, 0),
          expiresAt: new Date(now + HOLD_MS),
        })
        .returning({ id: bookings.id }),
      db.insert(bookingSeats).values(
        seats.map(seat => ({
          ...seat,
          showId,
          // The id does not exist yet when the batch is built, so look it up by code.
          bookingId: sql<number>`(select id from bookings where code = ${code})`,
        })),
      ),
    ]);
    if (!created)
      throw new Error("Insert returned no row");
    return created.id;
  });

  if (!error)
    return { data, error: null };
  return isConstraintError(error, "UNIQUE")
    ? { data: null, error: null }
    : { data: null, error };
};

/** `false` when the hold is gone. The WHERE decides, so a late payment cannot revive it. */
export const confirmBooking = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<boolean>> =>
  await tryCatch(async () => {
    const now = new Date();
    const updated = await db
      .update(bookings)
      .set({ status: "confirmed", paidAt: now })
      .where(
        and(
          eq(bookings.id, id),
          eq(bookings.status, "held"),
          gt(bookings.expiresAt, now),
        ),
      )
      .returning({ id: bookings.id });
    return updated.length > 0;
  });

/** Cancels and puts the seats back on sale. `false` when there was nothing to cancel. */
export const cancelBooking = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<boolean>> =>
  await tryCatch(async () => {
    const [updated] = await db.batch([
      db
        .update(bookings)
        .set({ status: "cancelled" })
        .where(
          and(
            eq(bookings.id, id),
            inArray(bookings.status, ["held", "confirmed"]),
            isNull(bookings.checkedInAt),
          ),
        )
        .returning({ id: bookings.id }),
      // Keyed on the booking's state, not on the statement above having matched: a ticket
      // scanned a moment ago stays confirmed and must keep its seats.
      db
        .update(bookingSeats)
        .set({ active: false })
        .where(
          inArray(
            bookingSeats.bookingId,
            db
              .select({ id: bookings.id })
              .from(bookings)
              .where(and(eq(bookings.id, id), eq(bookings.status, "cancelled"))),
          ),
        ),
    ]);
    return updated.length > 0;
  });

/** `false` when the ticket was already used, including by a scan a moment earlier. */
export const checkInBooking = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<boolean>> =>
  await tryCatch(async () => {
    const updated = await db
      .update(bookings)
      .set({ checkedInAt: new Date() })
      .where(
        and(
          eq(bookings.id, id),
          eq(bookings.status, "confirmed"),
          isNull(bookings.checkedInAt),
        ),
      )
      .returning({ id: bookings.id });
    return updated.length > 0;
  });
