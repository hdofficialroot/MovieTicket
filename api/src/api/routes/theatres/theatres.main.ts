import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";

import {
  assignManagerHandler,
  createScreenHandler,
  createTheatreHandler,
  listTheatresHandler,
} from "./theatres.handlers";
import {
  assignManagerRoute,
  createScreenRoute,
  createTheatreRoute,
  listTheatresRoute,
} from "./theatres.routes";

export const theatresRouter = createOpenApiRouter()
  .openapi(listTheatresRoute, listTheatresHandler)
  .openapi(createTheatreRoute, createTheatreHandler)
  .openapi(assignManagerRoute, assignManagerHandler)
  .openapi(createScreenRoute, createScreenHandler);
