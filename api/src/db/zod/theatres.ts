import type { ScreenLayout } from "@/db/schema";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";

import { z } from "zod";

import { screens, SEAT_TIERS, theatres } from "@/db/schema";

/** Bounds keep a typo from producing an auditorium the 3D view cannot render. */
const layoutSchema = z.object({
  screenWidth: z.number().min(3).max(40),
  screenHeight: z.number().min(1.5).max(30),
  screenBottom: z.number().min(0).max(5),
  firstRow: z.number().min(2).max(30),
  rowPitch: z.number().min(0.7).max(3),
  rowRise: z.number().min(0).max(1),
  rows: z
    .array(
      z.object({
        label: z.string().regex(/^[A-Z]{1,2}$/),
        tier: z.enum(SEAT_TIERS),
        blocks: z.array(z.number().int().min(1).max(30)).min(1).max(5),
      }),
    )
    .min(1)
    .max(40)
    .refine(
      rows => new Set(rows.map(row => row.label)).size === rows.length,
      "Row labels must be unique",
    ),
}) satisfies z.ZodType<ScreenLayout>;

export const theatreSchemas = {
  select: createSelectSchema(theatres),
  insert: createInsertSchema(theatres, {
    name: field => field.trim().min(1).max(120),
    city: field => field.trim().min(1).max(80),
    address: field => field.trim().min(1).max(240),
  }).omit({ id: true, managerId: true, createdAt: true, updatedAt: true }),
};

export const screenSchemas = {
  select: createSelectSchema(screens, { layout: layoutSchema }),
  insert: createInsertSchema(screens, {
    name: field => field.trim().min(1).max(60),
    format: field => field.trim().min(1).max(20),
    layout: layoutSchema,
  }).omit({ id: true, theatreId: true, createdAt: true, updatedAt: true }),
};
