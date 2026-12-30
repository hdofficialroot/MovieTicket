import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { timestamps } from "./columns";

/**
 * Built-in artwork the UI knows how to draw. It is what plays on the 3D auditorium's screen
 * and fills the poster when a movie has no `posterUrl` / `backdropUrl` of its own.
 */
export const FILM_SCENES = [
  "dunes",
  "orbit",
  "monsoon",
  "ocean",
  "forest",
  "highway",
] as const;

export const movies = sqliteTable("movies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title", { length: 120 }).notNull(),
  synopsis: text("synopsis").notNull(),
  genre: text("genre", { length: 60 }).notNull(),
  language: text("language", { length: 40 }).notNull(),
  certificate: text("certificate", { length: 10 }).notNull(),
  runtimeMinutes: integer("runtime_minutes").notNull(),
  scene: text("scene", { enum: FILM_SCENES }).notNull(),
  posterUrl: text("poster_url"),
  backdropUrl: text("backdrop_url"),
  /** Hidden rather than deleted: past bookings still point at the movie. */
  isActive: integer("is_active", { mode: "boolean" }).default(true).notNull(),
  ...timestamps,
});

export type Movie = typeof movies.$inferSelect;
export type NewMovie = typeof movies.$inferInsert;
