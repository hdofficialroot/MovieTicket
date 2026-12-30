import { createInsertSchema, createSelectSchema } from "drizzle-zod";

import { z } from "zod";

import { movies } from "@/db/schema";

// https only: these end up in an <img src>, and `javascript:` is a URL too.
const imageUrl = z.url({ protocol: /^https$/ }).max(500).nullish();

export const movieSchemas = {
  select: createSelectSchema(movies),
  insert: createInsertSchema(movies, {
    title: field => field.trim().min(1).max(120),
    synopsis: field => field.trim().min(1).max(2000),
    genre: field => field.trim().min(1).max(60),
    language: field => field.trim().min(1).max(40),
    certificate: field => field.trim().min(1).max(10),
    runtimeMinutes: field => field.int().min(1).max(600),
    posterUrl: imageUrl,
    backdropUrl: imageUrl,
  }).omit({ id: true, createdAt: true, updatedAt: true }),
};

export const movieUpdateSchema = movieSchemas.insert.partial();
