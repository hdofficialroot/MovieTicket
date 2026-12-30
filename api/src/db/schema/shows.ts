import { index, integer, sqliteTable } from "drizzle-orm/sqlite-core";

import { timestamps } from "./columns";
import { movies } from "./movies";
import { screens } from "./theatres";

/** One screening. Prices are integers in the currency's minor unit (paise). */
export const shows = sqliteTable(
  "shows",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    movieId: integer("movie_id")
      .notNull()
      .references(() => movies.id, { onDelete: "restrict" }),
    screenId: integer("screen_id")
      .notNull()
      .references(() => screens.id, { onDelete: "restrict" }),
    startsAt: integer("starts_at", { mode: "timestamp_ms" }).notNull(),
    /** Runtime plus turnaround; stored so an overlap check is one indexed query. */
    endsAt: integer("ends_at", { mode: "timestamp_ms" }).notNull(),
    priceStandard: integer("price_standard").notNull(),
    pricePremium: integer("price_premium").notNull(),
    priceRecliner: integer("price_recliner").notNull(),
    ...timestamps,
  },
  table => [
    index("shows_movie_starts_idx").on(table.movieId, table.startsAt),
    index("shows_screen_starts_idx").on(table.screenId, table.startsAt),
  ],
);

export type Show = typeof shows.$inferSelect;
