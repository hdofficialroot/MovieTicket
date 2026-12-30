import type { Screen, Theatre } from "@/db/schema";
import type { Result } from "@/lib/result";
import type { CurrentUser, DrizzleD1WithSchema } from "@/types";
import { and, asc, eq, isNull, or } from "drizzle-orm";

import { screens, theatres, user } from "@/db/schema";
import { tryCatch } from "@/lib/result";

type TheatreWithScreens = Theatre & {
  managerEmail: null | string;
  screens: Screen[];
};

/** The theatres this account runs. An admin runs all of them. */
export const listTheatres = async (
  db: DrizzleD1WithSchema,
  viewer: CurrentUser,
): Promise<Result<TheatreWithScreens[]>> =>
  await tryCatch(async () => {
    const mine = viewer.role === "admin" ? undefined : eq(theatres.managerId, viewer.id);

    const [theatreRows, screenRows] = await Promise.all([
      db
        .select({ theatre: theatres, managerEmail: user.email })
        .from(theatres)
        .leftJoin(user, eq(user.id, theatres.managerId))
        .where(mine)
        .orderBy(asc(theatres.name)),
      db
        .select({ screen: screens })
        .from(screens)
        .innerJoin(theatres, eq(theatres.id, screens.theatreId))
        .where(mine)
        .orderBy(asc(screens.name)),
    ]);

    return theatreRows.map(({ managerEmail, theatre }) => ({
      ...theatre,
      managerEmail,
      screens: screenRows
        .filter(({ screen }) => screen.theatreId === theatre.id)
        .map(({ screen }) => screen),
    }));
  });

export const getTheatre = async (
  db: DrizzleD1WithSchema,
  id: number,
): Promise<Result<null | Theatre>> =>
  await tryCatch(async () => {
    const [row] = await db.select().from(theatres).where(eq(theatres.id, id)).limit(1);
    return row ?? null;
  });

export const createTheatre = async (
  db: DrizzleD1WithSchema,
  values: Pick<Theatre, "address" | "city" | "name">,
): Promise<Result<Theatre>> =>
  await tryCatch(async () => {
    const [created] = await db.insert(theatres).values(values).returning();
    if (!created)
      throw new Error("Insert returned no row");
    return created;
  });

export const findUserIdByEmail = async (
  db: DrizzleD1WithSchema,
  email: string,
): Promise<Result<null | number>> =>
  await tryCatch(async () => {
    const [row] = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email.toLowerCase()))
      .limit(1);
    return row?.id ?? null;
  });

/**
 * Hands a theatre to an account and gives it the `manager` role, atomically.
 *
 * An admin keeps the admin role. The outgoing manager keeps theirs too, which grants
 * nothing by itself: every write checks who runs the theatre, not just the role.
 */
export const assignManager = async (
  db: DrizzleD1WithSchema,
  theatreId: number,
  managerId: number,
): Promise<Result<null | Theatre>> =>
  await tryCatch(async () => {
    const [[updated]] = await db.batch([
      db
        .update(theatres)
        .set({ managerId })
        .where(eq(theatres.id, theatreId))
        .returning(),
      db
        .update(user)
        .set({ role: "manager" })
        .where(and(eq(user.id, managerId), or(isNull(user.role), eq(user.role, "user")))),
    ]);
    return updated ?? null;
  });

export const createScreen = async (
  db: DrizzleD1WithSchema,
  theatreId: number,
  values: Pick<Screen, "format" | "layout" | "name">,
): Promise<Result<Screen>> =>
  await tryCatch(async () => {
    const [created] = await db
      .insert(screens)
      .values({ ...values, theatreId })
      .returning();
    if (!created)
      throw new Error("Insert returned no row");
    return created;
  });
