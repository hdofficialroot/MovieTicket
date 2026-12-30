import type { CurrentUser } from "@/types";

/**
 * Whether an account may act on a theatre. The `manager` role opens the management routes;
 * this is what stops one theatre's manager from touching another's shows.
 */
export const canManage = (user: CurrentUser, managerId: null | number): boolean =>
  user.role === "admin" || (user.role === "manager" && managerId === user.id);
