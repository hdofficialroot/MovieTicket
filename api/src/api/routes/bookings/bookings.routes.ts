import { createRoute, z } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";
import jsonContentRequired from "stoker/openapi/helpers/json-content-required";
import createErrorSchema from "stoker/openapi/schemas/create-error-schema";
import IdParamsSchema from "stoker/openapi/schemas/id-params";

import { requireAuth, requireRole } from "@/api/middlewares/require-auth.middleware";
import { bookingSchemas, bookingSeatSchema, movieSchemas, screenSchemas, showSchemas, theatreSchemas } from "@/db/zod";
import {
  authorizationHeaderSchema,
  forbiddenResponse,
  messageContent,
  unauthorizedResponse,
} from "@/lib/openapi/schemas";

const tags = ["Bookings"];

const MAX_SEATS = 8;

const bookingDetailSchema = bookingSchemas.select.extend({
  seats: z.array(bookingSeatSchema),
  show: showSchemas.select.pick({ id: true, startsAt: true }),
  movie: movieSchemas.select.pick({
    id: true,
    title: true,
    certificate: true,
    runtimeMinutes: true,
    scene: true,
    posterUrl: true,
  }),
  screen: screenSchemas.select.pick({ name: true, format: true }),
  theatre: theatreSchemas.select.pick({ id: true, name: true, city: true, address: true }),
});

/** Seats only. Prices are worked out on the server from the show and the seat's row. */
const holdSchema = z.object({
  showId: z.number().int().positive(),
  seats: z
    .array(
      z.object({
        row: z.string().regex(/^[A-Z]{1,2}$/),
        number: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(MAX_SEATS)
    .refine(
      seats => new Set(seats.map(seat => `${seat.row}${seat.number}`)).size === seats.length,
      "The same seat is listed twice",
    ),
});

const checkInSchema = z.object({
  code: z.string().trim().toUpperCase().min(1).max(12),
});

const invalidId = {
  [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
    createErrorSchema(IdParamsSchema),
    "Invalid id",
  ),
};

export const holdSeatsRoute = createRoute({
  tags,
  path: "/bookings",
  method: "post",
  summary: "Hold seats for eight minutes",
  description: "Replaces any hold you already have on the same show.",
  middleware: [requireAuth()],
  request: {
    headers: authorizationHeaderSchema,
    body: jsonContentRequired(holdSchema, "The show and seats"),
  },
  responses: {
    [HttpStatusCodes.CREATED]: jsonContent(z.object({ id: z.number() }), "The hold"),
    [HttpStatusCodes.BAD_REQUEST]: messageContent("No such seat"),
    ...unauthorizedResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("Show not found"),
    [HttpStatusCodes.CONFLICT]: messageContent("One of those seats was just taken"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(holdSchema),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to hold seats"),
  },
});

export const listBookingsRoute = createRoute({
  tags,
  path: "/bookings",
  method: "get",
  summary: "Your bookings",
  middleware: [requireAuth()],
  request: { headers: authorizationHeaderSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(
      z.object({ items: z.array(bookingDetailSchema) }),
      "Newest first",
    ),
    ...unauthorizedResponse,
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to fetch bookings"),
  },
});

export const getBookingRoute = createRoute({
  tags,
  path: "/bookings/{id}",
  method: "get",
  summary: "One of your bookings",
  middleware: [requireAuth()],
  request: { headers: authorizationHeaderSchema, params: IdParamsSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(bookingDetailSchema, "The booking"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("Booking not found"),
    ...invalidId,
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to fetch booking"),
  },
});

export const confirmBookingRoute = createRoute({
  tags,
  path: "/bookings/{id}/confirm",
  method: "post",
  summary: "Pay for a hold (simulated)",
  description:
    "No payment provider is connected: this marks the hold as paid. Before taking real "
    + "money, only the provider's verified webhook should be able to confirm a booking.",
  middleware: [requireAuth()],
  request: { headers: authorizationHeaderSchema, params: IdParamsSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(bookingDetailSchema, "The confirmed ticket"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("Booking not found"),
    [HttpStatusCodes.CONFLICT]: messageContent("That hold has run out"),
    ...invalidId,
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to confirm booking"),
  },
});

export const cancelBookingRoute = createRoute({
  tags,
  path: "/bookings/{id}/cancel",
  method: "post",
  summary: "Cancel a booking and release its seats",
  description: "Allowed until the show starts, unless the ticket has been used.",
  middleware: [requireAuth()],
  request: { headers: authorizationHeaderSchema, params: IdParamsSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(bookingDetailSchema, "The cancelled booking"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("Booking not found"),
    [HttpStatusCodes.CONFLICT]: messageContent("This booking can't be cancelled"),
    ...invalidId,
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to cancel booking"),
  },
});

export const checkInRoute = createRoute({
  tags,
  path: "/bookings/check-in",
  method: "post",
  summary: "Admit a ticket at a theatre you run",
  middleware: [requireAuth(), requireRole("admin", "manager")],
  request: {
    headers: authorizationHeaderSchema,
    body: jsonContentRequired(checkInSchema, "The code on the ticket"),
  },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(bookingDetailSchema, "Admitted"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("No ticket with that code"),
    [HttpStatusCodes.CONFLICT]: messageContent("Already used"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(checkInSchema),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to check in"),
  },
});

export type CancelBookingRoute = typeof cancelBookingRoute;
export type CheckInRoute = typeof checkInRoute;
export type ConfirmBookingRoute = typeof confirmBookingRoute;
export type GetBookingRoute = typeof getBookingRoute;
export type HoldSeatsRoute = typeof holdSeatsRoute;
export type ListBookingsRoute = typeof listBookingsRoute;
