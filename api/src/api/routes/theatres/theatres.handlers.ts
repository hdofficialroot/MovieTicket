import type {
  AssignManagerRoute,
  CreateScreenRoute,
  CreateTheatreRoute,
  ListTheatresRoute,
} from "./theatres.routes";
import type { AppRouteHandler } from "@/types";

import * as HttpStatusCodes from "stoker/http-status-codes";

import { canManage } from "@/lib/permissions";

import {
  assignManager,
  createScreen,
  createTheatre,
  findUserIdByEmail,
  getTheatre,
  listTheatres,
} from "./theatres.services";

export const listTheatresHandler: AppRouteHandler<ListTheatresRoute> = async (c) => {
  const { data, error } = await listTheatres(c.get("drizzle"), c.get("currentUser")!);

  if (error) {
    c.get("logger").error({ err: error }, "failed to fetch theatres");
    return c.json(
      { message: "Failed to fetch theatres" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json({ items: data }, HttpStatusCodes.OK);
};

export const createTheatreHandler: AppRouteHandler<CreateTheatreRoute> = async (c) => {
  const { data, error } = await createTheatre(c.get("drizzle"), c.req.valid("json"));

  if (error) {
    c.get("logger").error({ err: error }, "failed to add theatre");
    return c.json(
      { message: "Failed to add theatre" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json(data, HttpStatusCodes.CREATED);
};

export const assignManagerHandler: AppRouteHandler<AssignManagerRoute> = async (c) => {
  const { id } = c.req.valid("param");
  const db = c.get("drizzle");
  const failed = (err: Error) => {
    c.get("logger").error({ err }, "failed to assign manager");
    return c.json(
      { message: "Failed to assign manager" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  };

  const account = await findUserIdByEmail(db, c.req.valid("json").email);
  if (account.error)
    return failed(account.error);
  if (account.data === null) {
    return c.json(
      { message: "No account with that email. Ask them to sign up first." },
      HttpStatusCodes.NOT_FOUND,
    );
  }

  // Before the write, so a bad theatre id cannot promote an account on its way to a 404.
  const theatre = await getTheatre(db, id);
  if (theatre.error)
    return failed(theatre.error);
  if (!theatre.data)
    return c.json({ message: "Theatre not found" }, HttpStatusCodes.NOT_FOUND);

  const { data, error } = await assignManager(db, id, account.data);
  if (error)
    return failed(error);
  if (!data)
    return c.json({ message: "Theatre not found" }, HttpStatusCodes.NOT_FOUND);

  return c.json(data, HttpStatusCodes.OK);
};

export const createScreenHandler: AppRouteHandler<CreateScreenRoute> = async (c) => {
  const { id } = c.req.valid("param");
  const db = c.get("drizzle");

  const theatre = await getTheatre(db, id);
  if (!theatre.error && !theatre.data)
    return c.json({ message: "Theatre not found" }, HttpStatusCodes.NOT_FOUND);
  if (theatre.data && !canManage(c.get("currentUser")!, theatre.data.managerId))
    return c.json({ message: "Not your theatre" }, HttpStatusCodes.FORBIDDEN);

  const { data, error } = theatre.error
    ? theatre
    : await createScreen(db, id, c.req.valid("json"));

  if (error) {
    c.get("logger").error({ err: error }, "failed to add screen");
    return c.json(
      { message: "Failed to add screen" },
      HttpStatusCodes.INTERNAL_SERVER_ERROR,
    );
  }

  return c.json(data, HttpStatusCodes.CREATED);
};
