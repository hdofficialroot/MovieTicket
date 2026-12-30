import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

import { user } from "./auth.generated";
import { timestamps } from "./columns";
import { shows } from "./shows";

export const BOOKING_STATUSES = [
  "held",
  "confirmed",
  "cancelled",
  "expired",
] as const;

/**
 * A booking starts as a short hold and becomes a ticket when paid.
 *
 * Both foreign keys are `restrict`: this is the record of money changing hands, so neither
 * an account nor a show may disappear from underneath it.
 */
export const bookings = sqliteTable(
  "bookings",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Random, printed on the ticket. Ids are sequential, so they cannot be the ticket. */
    code: text("code", { length: 12 }).notNull().unique(),
    userId: integer("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    showId: integer("show_id")
      .notNull()
      .references(() => shows.id, { onDelete: "restrict" }),
    status: text("status", { enum: BOOKING_STATUSES }).notNull(),
    totalAmount: integer("total_amount").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    paidAt: integer("paid_at", { mode: "timestamp_ms" }),
    checkedInAt: integer("checked_in_at", { mode: "timestamp_ms" }),
    ...timestamps,
  },
  table => [
    index("bookings_user_created_idx").on(table.userId, table.createdAt),
    index("bookings_show_status_idx").on(table.showId, table.status),
  ],
);

export const bookingSeats = sqliteTable(
  "booking_seats",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    showId: integer("show_id")
      .notNull()
      .references(() => shows.id, { onDelete: "restrict" }),
    row: text("row", { length: 2 }).notNull(),
    number: integer("number").notNull(),
    price: integer("price").notNull(),
    /** False once released. The row stays so a cancelled ticket still lists its seats. */
    active: integer("active", { mode: "boolean" }).default(true).notNull(),
    ...timestamps,
  },
  table => [
    // THE double-booking guard. Two people racing for one seat is settled here, by SQLite,
    // not by a read-then-write in a service. Partial, so a released seat can be resold.
    uniqueIndex("booking_seats_live_seat_uidx")
      .on(table.showId, table.row, table.number)
      .where(sql`active = 1`),
    index("booking_seats_booking_idx").on(table.bookingId),
  ],
);

export type Booking = typeof bookings.$inferSelect;
