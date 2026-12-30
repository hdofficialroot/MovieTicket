import type {
  CreateMovieRoute,
  GetMovieRoute,
  ListMoviesRoute,
  UpdateMovieRoute,
} from "./movies.routes";
import type { AppRouteHandler } from "@/types";

import * as HttpStatusCodes from "stoker/http-status-codes";

import {
  createMovie,
  getMovie,
  listMovies,
  listMovieShows,
  updateMovie,
} from "./movies.services";

export const listMoviesHandler: AppRouteHandler<ListMoviesRoute> = async (c) => {
  const { all } = c.req.valid("query");
  const { data, error } = await listMovies(c.get("drizzle"), all ?? false);

  if (error) {
    c.get("logger").error({ err: error }, "failed to fetch movies");
    return c.json(
      { message: "Failed to fetch movies" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json({ items: data }, HttpStatusCodes.OK);
};

export const getMovieHandler: AppRouteHandler<GetMovieRoute> = async (c) => {
  const { id } = c.req.valid("param");
  const db = c.get("drizzle");
  const [movie, shows] = await Promise.all([getMovie(db, id), listMovieShows(db, id)]);

  if (movie.error || shows.error) {
    c.get("logger").error({ err: movie.error ?? shows.error }, "failed to fetch movie");
    return c.json(
      { message: "Failed to fetch movie" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  if (!movie.data)
    return c.json({ message: "Movie not found" }, HttpStatusCodes.NOT_FOUND);

  return c.json({ movie: movie.data, shows: shows.data }, HttpStatusCodes.OK);
};

export const createMovieHandler: AppRouteHandler<CreateMovieRoute> = async (c) => {
  const { data, error } = await createMovie(c.get("drizzle"), c.req.valid("json"));

  if (error) {
    c.get("logger").error({ err: error }, "failed to add movie");
    return c.json(
      { message: "Failed to add movie" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json(data, HttpStatusCodes.CREATED);
};

export const updateMovieHandler: AppRouteHandler<UpdateMovieRoute> = async (c) => {
  const { id } = c.req.valid("param");
  const { data, error } = await updateMovie(c.get("drizzle"), id, c.req.valid("json"));

  if (error) {
    c.get("logger").error({ err: error }, "failed to update movie");
    return c.json(
      { message: "Failed to update movie" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  if (!data)
    return c.json({ message: "Movie not found" }, HttpStatusCodes.NOT_FOUND);

  return c.json(data, HttpStatusCodes.OK);
};
