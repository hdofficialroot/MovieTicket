import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth.generated";
import { timestamps } from "./columns";

export const SEAT_TIERS = ["standard", "premium", "recliner"] as const;
export type SeatTier = (typeof SEAT_TIERS)[number];

/**
 * An auditorium, in metres. This is the single source for the seat map, the 3D view from
 * each seat and the check that a requested seat exists — so there is no `seats` table to
 * drift out of step with it. Rows run front to back.
 */
export type ScreenLayout = {
  /** Screen plane to the first row. */
  firstRow: number;
  rowPitch: number;
  /** Height gained per row. */
  rowRise: number;
  /** `blocks` are seat counts between aisles, left to right: `[4, 8, 4]`. */
  rows: { blocks: number[]; label: string; tier: SeatTier }[];
  /** Floor to the bottom edge of the screen. */
  screenBottom: number;
  screenHeight: number;
  screenWidth: number;
};

export const theatres = sqliteTable(
  "theatres",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name", { length: 120 }).notNull(),
    city: text("city", { length: 80 }).notNull(),
    address: text("address", { length: 240 }).notNull(),
    // A theatre outlives whoever happens to run it.
    managerId: integer("manager_id").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  table => [index("theatres_manager_idx").on(table.managerId)],
);

export const screens = sqliteTable(
  "screens",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    theatreId: integer("theatre_id")
      .notNull()
      .references(() => theatres.id, { onDelete: "cascade" }),
    name: text("name", { length: 60 }).notNull(),
    format: text("format", { length: 20 }).notNull(),
    layout: text("layout", { mode: "json" }).$type<ScreenLayout>().notNull(),
    ...timestamps,
  },
  table => [index("screens_theatre_idx").on(table.theatreId)],
);

export type Screen = typeof screens.$inferSelect;
export type Theatre = typeof theatres.$inferSelect;
