import { createSelectSchema } from "drizzle-zod";

import { bookings, bookingSeats } from "@/db/schema";

export const bookingSchemas = {
  select: createSelectSchema(bookings),
};

export const bookingSeatSchema = createSelectSchema(bookingSeats).pick({
  row: true,
  number: true,
  price: true,
});
