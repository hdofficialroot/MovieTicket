import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";

import {
  createMovieHandler,
  getMovieHandler,
  listMoviesHandler,
  updateMovieHandler,
} from "./movies.handlers";
import {
  createMovieRoute,
  getMovieRoute,
  listMoviesRoute,
  updateMovieRoute,
} from "./movies.routes";

export const moviesRouter = createOpenApiRouter()
  .openapi(listMoviesRoute, listMoviesHandler)
  .openapi(createMovieRoute, createMovieHandler)
  .openapi(getMovieRoute, getMovieHandler)
  .openapi(updateMovieRoute, updateMovieHandler);
