import { createInsertSchema, createSelectSchema } from "drizzle-zod";

import { z } from "zod";

import { shows } from "@/db/schema";

const price = z.number().int().min(0).max(10_000_000);

export const showSchemas = {
  select: createSelectSchema(shows),
  insert: createInsertSchema(shows, {
    startsAt: z.iso.datetime({ offset: true }).transform(value => new Date(value)),
    priceStandard: price,
    pricePremium: price,
    priceRecliner: price,
  }).omit({ id: true, endsAt: true, createdAt: true, updatedAt: true }),
};
