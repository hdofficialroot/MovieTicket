import { z } from "@hono/zod-openapi";
import * as HttpStatusCodes from "stoker/http-status-codes";
import jsonContent from "stoker/openapi/helpers/json-content";
import createMessageObjectSchema from "stoker/openapi/schemas/create-message-object";

/**
 * Declares the bearer token on a route so Scalar's "Send" button has somewhere to put it.
 *
 * Add it to `request.headers` on every authenticated route — it is documentation, not
 * enforcement; `requireAuth()` is what actually rejects a missing token.
 */
export const authorizationHeaderSchema = z.object({
  Authorization: z
    .string()
    .regex(/^Bearer\s.+/)
    .openapi({
      description:
        "Bearer token returned in the `set-auth-token` header at sign-in.",
      example: "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    }),
});

/** A `{ message }` response, which is the shape of every error our handlers return. */
export const messageContent = (message: string) =>
  jsonContent(createMessageObjectSchema(message), message);

/** What `requireAuth()` and `requireRole()` can answer, for spreading into `responses`. */
export const unauthorizedResponse = {
  [HttpStatusCodes.UNAUTHORIZED]: messageContent("Unauthorized"),
};
export const forbiddenResponse = {
  [HttpStatusCodes.FORBIDDEN]: messageContent("Forbidden"),
};
