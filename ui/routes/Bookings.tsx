import type { Booking } from "@/lib/types";

import { Link } from "react-router";

import Poster from "@/components/Poster";
import { day, money, time } from "@/lib/format";
import { useApi } from "@/lib/use-api";

const STATUS = {
  cancelled: "Cancelled",
  confirmed: "Booked",
  expired: "Hold ran out",
  held: "Held, not paid",
} as const;

export default function Bookings() {
  const { data, error } = useApi<{ items: Booking[] }>("/bookings");

  return (
    <section className="page page--narrow">
      <h1>My tickets</h1>
      {!data && <p className="note">{error ?? "Loading…"}</p>}
      {data?.items.length === 0 && (
        <p className="note">
          No tickets yet.
          {" "}
          <Link to="/">See what's showing</Link>
        </p>
      )}
      <ul className="rows">
        {data?.items.map(booking => (
          <li key={booking.id}>
            <Link className="booking-row" to={`/bookings/${booking.id}`} data-void={["cancelled", "expired"].includes(booking.status) || undefined}>
              <Poster movie={booking.movie} />
              <div>
                <h2>{booking.movie.title}</h2>
                <p>{`${day(booking.show.startsAt)}, ${time(booking.show.startsAt)} at ${booking.theatre.name}`}</p>
                <p className="muted">
                  {`${booking.seats.map(seat => `${seat.row}${seat.number}`).join(", ")} for ${money(booking.totalAmount)}`}
                </p>
              </div>
              <span className="badge" data-status={booking.status}>{STATUS[booking.status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
