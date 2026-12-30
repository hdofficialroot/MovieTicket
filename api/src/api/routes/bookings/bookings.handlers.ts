import type {
  CancelBookingRoute,
  CheckInRoute,
  ConfirmBookingRoute,
  GetBookingRoute,
  HoldSeatsRoute,
  ListBookingsRoute,
} from "./bookings.routes";
import type { PricedSeat } from "./bookings.services";
import type { ScreenLayout, Show } from "@/db/schema";
import type { AppRouteHandler } from "@/types";

import * as HttpStatusCodes from "stoker/http-status-codes";

import { getShow } from "@/api/routes/shows/shows.services";
import { canManage } from "@/lib/permissions";

import {
  cancelBooking,
  checkInBooking,
  confirmBooking,
  getBooking,
  holdSeats,
  listBookings,
} from "./bookings.services";

/** Prices each seat from its row, or `null` if one of them is not in this auditorium. */
const priceSeats = (
  seats: { number: number; row: string }[],
  layout: ScreenLayout,
  show: Show,
): null | PricedSeat[] => {
  const prices = {
    standard: show.priceStandard,
    premium: show.pricePremium,
    recliner: show.priceRecliner,
  };
  const priced: PricedSeat[] = [];

  for (const seat of seats) {
    const row = layout.rows.find(each => each.label === seat.row);
    if (!row || seat.number > row.blocks.reduce((sum, block) => sum + block, 0))
      return null;
    priced.push({ ...seat, price: prices[row.tier] });
  }

  return priced;
};

export const holdSeatsHandler: AppRouteHandler<HoldSeatsRoute> = async (c) => {
  const { seats, showId } = c.req.valid("json");
  const db = c.get("drizzle");
  const failed = (err: Error) => {
    c.get("logger").error({ err }, "failed to hold seats");
    return c.json(
      { message: "Failed to hold seats" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  };

  const show = await getShow(db, showId);
  if (show.error)
    return failed(show.error);
  if (!show.data)
    return c.json({ message: "Show not found" }, HttpStatusCodes.NOT_FOUND);
  if (show.data.show.startsAt.getTime() <= Date.now())
    return c.json({ message: "This show has already started" }, HttpStatusCodes.CONFLICT);

  const priced = priceSeats(seats, show.data.screen.layout, show.data.show);
  if (!priced)
    return c.json({ message: "No such seat" }, HttpStatusCodes.BAD_REQUEST);

  const { data: id, error } = await holdSeats(db, {
    seats: priced,
    showId,
    userId: c.get("currentUser")!.id,
  });
  if (error)
    return failed(error);
  if (id === null) {
    return c.json(
      { message: "One of those seats was just taken. Pick another." },
      HttpStatusCodes.CONFLICT,
    );
  }

  return c.json({ id }, HttpStatusCodes.CREATED);
};

export const listBookingsHandler: AppRouteHandler<ListBookingsRoute> = async (c) => {
  const { data, error } = await listBookings(c.get("drizzle"), c.get("currentUser")!.id);

  if (error) {
    c.get("logger").error({ err: error }, "failed to fetch bookings");
    return c.json(
      { message: "Failed to fetch bookings" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json({ items: data }, HttpStatusCodes.OK);
};

export const getBookingHandler: AppRouteHandler<GetBookingRoute> = async (c) => {
  const { data, error } = await getBooking(c.get("drizzle"), c.req.valid("param"));

  if (error) {
    c.get("logger").error({ err: error }, "failed to fetch booking");
    return c.json(
      { message: "Failed to fetch booking" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }
  if (!data)
    return c.json({ message: "Booking not found" }, HttpStatusCodes.NOT_FOUND);
  if (data.booking.userId !== c.get("currentUser")!.id)
    return c.json({ message: "Not your booking" }, HttpStatusCodes.FORBIDDEN);

  return c.json(data.booking, HttpStatusCodes.OK);
};

export const confirmBookingHandler: AppRouteHandler<ConfirmBookingRoute> = async (c) => {
  const key = c.req.valid("param");
  const db = c.get("drizzle");
  const failed = (err: Error) => {
    c.get("logger").error({ err }, "failed to confirm booking");
    return c.json(
      { message: "Failed to confirm booking" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  };

  const existing = await getBooking(db, key);
  if (existing.error)
    return failed(existing.error);
  if (!existing.data)
    return c.json({ message: "Booking not found" }, HttpStatusCodes.NOT_FOUND);
  if (existing.data.booking.userId !== c.get("currentUser")!.id)
    return c.json({ message: "Not your booking" }, HttpStatusCodes.FORBIDDEN);
  // A retried payment (double click, flaky network) gets its ticket, not an error.
  if (existing.data.booking.status === "confirmed")
    return c.json(existing.data.booking, HttpStatusCodes.OK);

  const confirmed = await confirmBooking(db, key.id);
  if (confirmed.error)
    return failed(confirmed.error);
  if (!confirmed.data) {
    return c.json(
      { message: "That hold has run out. Pick your seats again." },
      HttpStatusCodes.CONFLICT,
    );
  }

  const { data, error } = await getBooking(db, key);
  if (error)
    return failed(error);
  if (!data)
    return c.json({ message: "Booking not found" }, HttpStatusCodes.NOT_FOUND);

  return c.json(data.booking, HttpStatusCodes.OK);
};

export const cancelBookingHandler: AppRouteHandler<CancelBookingRoute> = async (c) => {
  const key = c.req.valid("param");
  const db = c.get("drizzle");
  const failed = (err: Error) => {
    c.get("logger").error({ err }, "failed to cancel booking");
    return c.json(
      { message: "Failed to cancel booking" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  };

  const existing = await getBooking(db, key);
  if (existing.error)
    return failed(existing.error);
  if (!existing.data)
    return c.json({ message: "Booking not found" }, HttpStatusCodes.NOT_FOUND);

  const { booking } = existing.data;
  if (booking.userId !== c.get("currentUser")!.id)
    return c.json({ message: "Not your booking" }, HttpStatusCodes.FORBIDDEN);
  if (booking.show.startsAt.getTime() <= Date.now())
    return c.json({ message: "This show has already started" }, HttpStatusCodes.CONFLICT);

  const cancelled = await cancelBooking(db, key.id);
  if (cancelled.error)
    return failed(cancelled.error);
  if (!cancelled.data)
    return c.json({ message: "This booking can't be cancelled" }, HttpStatusCodes.CONFLICT);

  return c.json({ ...booking, status: "cancelled" as const }, HttpStatusCodes.OK);
};

export const checkInHandler: AppRouteHandler<CheckInRoute> = async (c) => {
  const db = c.get("drizzle");
  const failed = (err: Error) => {
    c.get("logger").error({ err }, "failed to check in");
    return c.json(
      { message: "Failed to check in" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  };

  const { data, error } = await getBooking(db, c.req.valid("json"));
  if (error)
    return failed(error);
  if (!data)
    return c.json({ message: "No ticket with that code" }, HttpStatusCodes.NOT_FOUND);
  if (!canManage(c.get("currentUser")!, data.managerId)) {
    return c.json(
      { message: "This ticket is for a theatre you don't run" },
      HttpStatusCodes.FORBIDDEN,
    );
  }

  const { booking } = data;
  if (booking.status !== "confirmed") {
    return c.json(
      { message: `Not valid: this booking is ${booking.status === "held" ? "unpaid" : booking.status}` },
      HttpStatusCodes.CONFLICT,
    );
  }

  const admitted = await checkInBooking(db, booking.id);
  if (admitted.error)
    return failed(admitted.error);
  if (!admitted.data)
    return c.json({ message: "Already used" }, HttpStatusCodes.CONFLICT);

  return c.json({ ...booking, checkedInAt: new Date() }, HttpStatusCodes.OK);
};
