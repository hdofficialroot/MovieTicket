import { createOpenApiRouter } from "@/lib/factories/create-openapi-router";

import {
  cancelBookingHandler,
  checkInHandler,
  confirmBookingHandler,
  getBookingHandler,
  holdSeatsHandler,
  listBookingsHandler,
} from "./bookings.handlers";
import {
  cancelBookingRoute,
  checkInRoute,
  confirmBookingRoute,
  getBookingRoute,
  holdSeatsRoute,
  listBookingsRoute,
} from "./bookings.routes";

export const bookingsRouter = createOpenApiRouter()
  .openapi(listBookingsRoute, listBookingsHandler)
  .openapi(holdSeatsRoute, holdSeatsHandler)
  .openapi(checkInRoute, checkInHandler)
  .openapi(getBookingRoute, getBookingHandler)
  .openapi(confirmBookingRoute, confirmBookingHandler)
  .openapi(cancelBookingRoute, cancelBookingHandler);
