import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";

import {
  createShowHandler,
  deleteShowHandler,
  getShowHandler,
  listShowsHandler,
} from "./shows.handlers";
import {
  createShowRoute,
  deleteShowRoute,
  getShowRoute,
  listShowsRoute,
} from "./shows.routes";

export const showsRouter = createOpenApiRouter()
  .openapi(listShowsRoute, listShowsHandler)
  .openapi(createShowRoute, createShowHandler)
  .openapi(getShowRoute, getShowHandler)
  .openapi(deleteShowRoute, deleteShowHandler);
