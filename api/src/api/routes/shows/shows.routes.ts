import { createRoute, z } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";
import jsonContentRequired from "stoker/openapi/helpers/json-content-required";
import createErrorSchema from "stoker/openapi/schemas/create-error-schema";
import IdParamsSchema from "stoker/openapi/schemas/id-params";

import { requireAuth, requireRole } from "@/api/middlewares/require-auth.middleware";
import { movieSchemas, screenSchemas, showSchemas, theatreSchemas } from "@/db/zod";
import {
  authorizationHeaderSchema,
  forbiddenResponse,
  messageContent,
  unauthorizedResponse,
} from "@/lib/openapi/schemas";

const tags = ["Shows"];

const seatMapSchema = z.object({
  show: showSchemas.select,
  movie: movieSchemas.select,
  screen: screenSchemas.select,
  // Public, so no `managerId`: which account runs a theatre is not the customer's business.
  theatre: theatreSchemas.select.pick({ id: true, name: true, city: true, address: true }),
  taken: z.array(z.object({ row: z.string(), number: z.number() })),
});

const managedShowSchema = showSchemas.select
  .pick({ id: true, startsAt: true, endsAt: true })
  .extend({
    movieTitle: z.string(),
    screenName: z.string(),
    theatreName: z.string(),
    capacity: z.number(),
    seatsSold: z.number(),
    revenue: z.number(),
  });

export const getShowRoute = createRoute({
  tags,
  path: "/shows/{id}",
  method: "get",
  summary: "A show with its auditorium layout and taken seats",
  request: { params: IdParamsSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(seatMapSchema, "The seat map"),
    [HttpStatusCodes.NOT_FOUND]: messageContent("Show not found"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(IdParamsSchema),
      "Invalid id",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to fetch show"),
  },
});

export const listShowsRoute = createRoute({
  tags,
  path: "/shows",
  method: "get",
  summary: "Upcoming shows you run, with sales",
  middleware: [requireAuth(), requireRole("admin", "manager")],
  request: { headers: authorizationHeaderSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(
      z.object({ items: z.array(managedShowSchema) }),
      "Shows, soonest first",
    ),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to fetch shows"),
  },
});

export const createShowRoute = createRoute({
  tags,
  path: "/shows",
  method: "post",
  summary: "Schedule a show on a screen you run",
  description: "`startsAt` is ISO 8601 with an offset. Prices are in minor units.",
  middleware: [requireAuth(), requireRole("admin", "manager")],
  request: {
    headers: authorizationHeaderSchema,
    body: jsonContentRequired(showSchemas.insert, "The show"),
  },
  responses: {
    [HttpStatusCodes.CREATED]: jsonContent(showSchemas.select, "The created show"),
    [HttpStatusCodes.BAD_REQUEST]: messageContent("Start time is in the past"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("No such movie or screen"),
    [HttpStatusCodes.CONFLICT]: messageContent("That screen is already in use then"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(showSchemas.insert),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to schedule show"),
  },
});

export const deleteShowRoute = createRoute({
  tags,
  path: "/shows/{id}",
  method: "delete",
  summary: "Remove a show nobody has booked",
  middleware: [requireAuth(), requireRole("admin", "manager")],
  request: { headers: authorizationHeaderSchema, params: IdParamsSchema },
  responses: {
    [HttpStatusCodes.NO_CONTENT]: { description: "Removed" },
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("Show not found"),
    [HttpStatusCodes.CONFLICT]: messageContent("This show has bookings"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(IdParamsSchema),
      "Invalid id",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to remove show"),
  },
});

export type CreateShowRoute = typeof createShowRoute;
export type DeleteShowRoute = typeof deleteShowRoute;
export type GetShowRoute = typeof getShowRoute;
export type ListShowsRoute = typeof listShowsRoute;
