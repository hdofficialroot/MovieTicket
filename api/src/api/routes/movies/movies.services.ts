import type { Movie, NewMovie } from "@/db/schema";
import type { Result } from "@/lib/result";
import type { DrizzleD1WithSchema } from "@/types";
import { and, asc, desc, eq, gt, lt } from "drizzle-orm";

import { movies, screens, shows, theatres } from "@/db/schema";
import { tryCatch } from "@/lib/result";

const LISTING_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

// ponytail: no pagination, a catalogue is tens of rows; add limit/offset if it reaches hundreds.
export const listMovies = async (
  db: DrizzleD1WithSchema,
  includeHidden: boolean,
): Promise<Result<Movie[]>> =>
  await tryCatch(async () =>
    await db
      .select()
      .from(movies)
      .where(includeHidden ? undefined : eq(movies.isActive, true))
      .orderBy(desc(movies.createdAt), desc(movies.id)));

export const getMovie = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<Movie | null>> =>
  await tryCatch(async () => {
    const [row] = await db.select().from(movies).where(eq(movies.id, id)).limit(1);
    return row ?? null;
  });

/**
 * Upcoming shows, soonest first. Seat availability is deliberately absent: counting sold
 * seats for every show on the page would read thousands of rows per visit, and D1 bills by
 * rows read. The seat map answers it for the one show that matters.
 */
export const listMovieShows = async (db: DrizzleD1WithSchema, movieId: number) =>
  await tryCatch(async () => {
    const now = Date.now();
    return await db
      .select({
        id: shows.id,
        startsAt: shows.startsAt,
        priceStandard: shows.priceStandard,
        pricePremium: shows.pricePremium,
        priceRecliner: shows.priceRecliner,
        screenName: screens.name,
        format: screens.format,
        theatreId: theatres.id,
        theatreName: theatres.name,
        city: theatres.city,
      })
      .from(shows)
      .innerJoin(screens, eq(screens.id, shows.screenId))
      .innerJoin(theatres, eq(theatres.id, screens.theatreId))
      .where(
        and(
          eq(shows.movieId, movieId),
          gt(shows.startsAt, new Date(now)),
          lt(shows.startsAt, new Date(now + LISTING_WINDOW_MS)),
        ),
      )
      .orderBy(asc(shows.startsAt));
  });

export const createMovie = async (
  db: DrizzleD1WithSchema,
  values: NewMovie,
): Promise<Result<Movie>> =>
  await tryCatch(async () => {
    const [created] = await db.insert(movies).values(values).returning();
    if (!created)
      throw new Error("Insert returned no row");
    return created;
  });

export const updateMovie = async (
  db: DrizzleD1WithSchema,
  id: number,
  values: Partial<NewMovie>,
): Promise<Result<Movie | null>> =>
  await tryCatch(async () => {
    const [updated] = await db
      .update(movies)
      .set(values)
      .where(eq(movies.id, id))
      .returning();
    return updated ?? null;
  });
