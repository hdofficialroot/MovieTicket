import { createRoute, z } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";
import jsonContentRequired from "stoker/openapi/helpers/json-content-required";
import createErrorSchema from "stoker/openapi/schemas/create-error-schema";
import IdParamsSchema from "stoker/openapi/schemas/id-params";

import { requireAuth, requireRole } from "@/api/middlewares/require-auth.middleware";
import { movieSchemas, movieUpdateSchema, showSchemas } from "@/db/zod";
import {
  authorizationHeaderSchema,
  forbiddenResponse,
  messageContent,
  unauthorizedResponse,
} from "@/lib/openapi/schemas";

const tags = ["Movies"];

const listQuerySchema = z.object({
  all: z.stringbool().optional().openapi({
    param: { name: "all", in: "query", required: false },
    description: "Include movies that are no longer listed.",
    example: true,
  }),
});

const movieShowSchema = showSchemas.select
  .pick({
    id: true,
    startsAt: true,
    priceStandard: true,
    pricePremium: true,
    priceRecliner: true,
  })
  .extend({
    screenName: z.string(),
    format: z.string(),
    theatreId: z.number(),
    theatreName: z.string(),
    city: z.string(),
  });

export const listMoviesRoute = createRoute({
  tags,
  path: "/movies",
  method: "get",
  summary: "List movies",
  request: { query: listQuerySchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(
      z.object({ items: z.array(movieSchemas.select) }),
      "Movies, newest first",
    ),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(listQuerySchema),
      "Invalid query",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to fetch movies"),
  },
});

export const getMovieRoute = createRoute({
  tags,
  path: "/movies/{id}",
  method: "get",
  summary: "One movie and its upcoming shows",
  request: { params: IdParamsSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(
      z.object({ movie: movieSchemas.select, shows: z.array(movieShowSchema) }),
      "The movie, with shows in the next 14 days",
    ),
    [HttpStatusCodes.NOT_FOUND]: messageContent("Movie not found"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(IdParamsSchema),
      "Invalid id",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to fetch movie"),
  },
});

export const createMovieRoute = createRoute({
  tags,
  path: "/movies",
  method: "post",
  summary: "Add a movie (admin)",
  middleware: [requireAuth(), requireRole("admin")],
  request: {
    headers: authorizationHeaderSchema,
    body: jsonContentRequired(movieSchemas.insert, "The movie"),
  },
  responses: {
    [HttpStatusCodes.CREATED]: jsonContent(movieSchemas.select, "The created movie"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(movieSchemas.insert),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to add movie"),
  },
});

export const updateMovieRoute = createRoute({
  tags,
  path: "/movies/{id}",
  method: "patch",
  summary: "Edit or unlist a movie (admin)",
  middleware: [requireAuth(), requireRole("admin")],
  request: {
    headers: authorizationHeaderSchema,
    params: IdParamsSchema,
    body: jsonContentRequired(movieUpdateSchema, "The fields to change"),
  },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(movieSchemas.select, "The updated movie"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("Movie not found"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(movieUpdateSchema),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to update movie"),
  },
});

export type CreateMovieRoute = typeof createMovieRoute;
export type GetMovieRoute = typeof getMovieRoute;
export type ListMoviesRoute = typeof listMoviesRoute;
export type UpdateMovieRoute = typeof updateMovieRoute;
