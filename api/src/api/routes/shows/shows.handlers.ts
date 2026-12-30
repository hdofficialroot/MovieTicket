import type {
  CreateShowRoute,
  DeleteShowRoute,
  GetShowRoute,
  ListShowsRoute,
} from "./shows.routes";
import type { AppRouteHandler } from "@/types";

import * as HttpStatusCodes from "stoker/http-status-codes";

import { canManage } from "@/lib/permissions";

import {
  createShow,
  deleteShow,
  getShow,
  getShowParents,
  listManagedShows,
  listTakenSeats,
} from "./shows.services";

/** Time to empty and clean the auditorium between shows. */
const TURNAROUND_MINUTES = 20;

export const getShowHandler: AppRouteHandler<GetShowRoute> = async (c) => {
  const { id } = c.req.valid("param");
  const db = c.get("drizzle");
  const [show, taken] = await Promise.all([getShow(db, id), listTakenSeats(db, id)]);

  if (show.error || taken.error) {
    c.get("logger").error({ err: show.error ?? taken.error }, "failed to fetch show");
    return c.json(
      { message: "Failed to fetch show" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  if (!show.data)
    return c.json({ message: "Show not found" }, HttpStatusCodes.NOT_FOUND);

  // Response schemas are not applied at runtime, so `managerId` is left out by hand.
  const { address, city, id: theatreId, name } = show.data.theatre;

  return c.json(
    {
      show: show.data.show,
      movie: show.data.movie,
      screen: show.data.screen,
      theatre: { id: theatreId, name, city, address },
      taken: taken.data,
    },
    HttpStatusCodes.OK,
  );
};

export const listShowsHandler: AppRouteHandler<ListShowsRoute> = async (c) => {
  const { data, error } = await listManagedShows(
    c.get("drizzle"),
    c.get("currentUser")!,
  );

  if (error) {
    c.get("logger").error({ err: error }, "failed to fetch shows");
    return c.json(
      { message: "Failed to fetch shows" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json({ items: data }, HttpStatusCodes.OK);
};

export const createShowHandler: AppRouteHandler<CreateShowRoute> = async (c) => {
  const values = c.req.valid("json");
  const db = c.get("drizzle");
  const failed = (err: Error) => {
    c.get("logger").error({ err }, "failed to schedule show");
    return c.json(
      { message: "Failed to schedule show" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  };

  if (values.startsAt.getTime() <= Date.now()) {
    return c.json({ message: "Start time is in the past" }, HttpStatusCodes.BAD_REQUEST);
  }

  const parents = await getShowParents(db, values.movieId, values.screenId);
  if (parents.error)
    return failed(parents.error);

  const { movie, screen } = parents.data;
  if (!movie || !screen)
    return c.json({ message: "No such movie or screen" }, HttpStatusCodes.NOT_FOUND);
  if (!canManage(c.get("currentUser")!, screen.managerId))
    return c.json({ message: "Not your theatre" }, HttpStatusCodes.FORBIDDEN);

  const { data, error } = await createShow(db, {
    ...values,
    endsAt: new Date(
      values.startsAt.getTime() + (movie.runtimeMinutes + TURNAROUND_MINUTES) * 60_000,
    ),
  });
  if (error)
    return failed(error);
  if (!data) {
    return c.json(
      { message: "That screen is already in use then" },
      HttpStatusCodes.CONFLICT,
    );
  }

  return c.json(data, HttpStatusCodes.CREATED);
};

export const deleteShowHandler: AppRouteHandler<DeleteShowRoute> = async (c) => {
  const { id } = c.req.valid("param");
  const db = c.get("drizzle");

  const existing = await getShow(db, id);
  if (!existing.error && !existing.data)
    return c.json({ message: "Show not found" }, HttpStatusCodes.NOT_FOUND);
  if (
    existing.data
    && !canManage(c.get("currentUser")!, existing.data.theatre.managerId)
  ) {
    return c.json({ message: "Not your theatre" }, HttpStatusCodes.FORBIDDEN);
  }

  const { data: deleted, error } = existing.error ? existing : await deleteShow(db, id);

  if (error) {
    c.get("logger").error({ err: error }, "failed to remove show");
    return c.json(
      { message: "Failed to remove show" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  if (!deleted)
    return c.json({ message: "This show has bookings" }, HttpStatusCodes.CONFLICT);

  return c.body(null, HttpStatusCodes.NO_CONTENT);
};
