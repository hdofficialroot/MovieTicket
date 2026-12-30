import { createRoute, z } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";
import jsonContentRequired from "stoker/openapi/helpers/json-content-required";
import createErrorSchema from "stoker/openapi/schemas/create-error-schema";
import IdParamsSchema from "stoker/openapi/schemas/id-params";

import { requireAuth, requireRole } from "@/api/middlewares/require-auth.middleware";
import { screenSchemas, theatreSchemas } from "@/db/zod";
import {
  authorizationHeaderSchema,
  forbiddenResponse,
  messageContent,
  unauthorizedResponse,
} from "@/lib/openapi/schemas";

const tags = ["Theatres"];

const assignManagerSchema = z.object({
  email: z.email().openapi({ example: "manager@example.com" }),
});

export const listTheatresRoute = createRoute({
  tags,
  path: "/theatres",
  method: "get",
  summary: "Theatres you run, with their screens",
  description: "A manager sees their own; an admin sees all.",
  middleware: [requireAuth(), requireRole("admin", "manager")],
  request: { headers: authorizationHeaderSchema },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(
      z.object({
        items: z.array(
          theatreSchemas.select.extend({
            managerEmail: z.string().nullable(),
            screens: z.array(screenSchemas.select),
          }),
        ),
      }),
      "Theatres",
    ),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to fetch theatres"),
  },
});

export const createTheatreRoute = createRoute({
  tags,
  path: "/theatres",
  method: "post",
  summary: "Add a theatre (admin)",
  middleware: [requireAuth(), requireRole("admin")],
  request: {
    headers: authorizationHeaderSchema,
    body: jsonContentRequired(theatreSchemas.insert, "The theatre"),
  },
  responses: {
    [HttpStatusCodes.CREATED]: jsonContent(theatreSchemas.select, "The created theatre"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(theatreSchemas.insert),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to add theatre"),
  },
});

export const assignManagerRoute = createRoute({
  tags,
  path: "/theatres/{id}/manager",
  method: "post",
  summary: "Put an existing account in charge of a theatre (admin)",
  middleware: [requireAuth(), requireRole("admin")],
  request: {
    headers: authorizationHeaderSchema,
    params: IdParamsSchema,
    body: jsonContentRequired(assignManagerSchema, "The account's email"),
  },
  responses: {
    [HttpStatusCodes.OK]: jsonContent(theatreSchemas.select, "The updated theatre"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("No such theatre or account"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(assignManagerSchema),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to assign manager"),
  },
});

export const createScreenRoute = createRoute({
  tags,
  path: "/theatres/{id}/screens",
  method: "post",
  summary: "Add a screen to a theatre you run",
  middleware: [requireAuth(), requireRole("admin", "manager")],
  request: {
    headers: authorizationHeaderSchema,
    params: IdParamsSchema,
    body: jsonContentRequired(screenSchemas.insert, "The screen and its layout"),
  },
  responses: {
    [HttpStatusCodes.CREATED]: jsonContent(screenSchemas.select, "The created screen"),
    ...unauthorizedResponse,
    ...forbiddenResponse,
    [HttpStatusCodes.NOT_FOUND]: messageContent("Theatre not found"),
    [HttpStatusCodes.UNPROCESSABLE_ENTITY]: jsonContent(
      createErrorSchema(screenSchemas.insert),
      "The validation error(s)",
    ),
    [HttpStatusCodes.INTERNAL_SERVER_ERROR]: messageContent("Failed to add screen"),
  },
});

export type AssignManagerRoute = typeof assignManagerRoute;
export type CreateScreenRoute = typeof createScreenRoute;
export type CreateTheatreRoute = typeof createTheatreRoute;
export type ListTheatresRoute = typeof listTheatresRoute;
