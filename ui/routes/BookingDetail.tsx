import type { Booking } from "@/lib/types";

import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import Poster from "@/components/Poster";
import QrCode from "@/components/QrCode";
import { api } from "@/lib/api";
import { day, money, time } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";

function seatList(booking: Booking) {
  return booking.seats.map(seat => `${seat.row}${seat.number}`);
}

/** Checkout while the seats are held, and the ticket once they are paid for. */
export default function BookingDetail() {
  const { id } = useParams();
  const { data: booking, error, reload } = useApi<Booking>(`/bookings/${id}`);

  if (!booking)
    return <section className="page"><p className="note">{error ?? "Loading…"}</p></section>;

  return (
    <section className="page page--narrow">
      {booking.status === "held"
        ? <Checkout booking={booking} reload={reload} />
        : <Ticket booking={booking} reload={reload} />}
    </section>
  );
}

function useCountdown(until: string, onDone: () => void) {
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((new Date(until).getTime() - now) / 1000));
  const done = left === 0;

  useEffect(() => {
    if (done) {
      onDone();
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [done, onDone]);

  return left;
}

function Checkout({ booking, reload }: { booking: Booking; reload: () => void }) {
  const navigate = useNavigate();
  const left = useCountdown(booking.expiresAt, reload);
  const [busy, setBusy] = useState(false);

  async function act(action: "cancel" | "confirm") {
    setBusy(true);
    try {
      await api(`/bookings/${booking.id}/${action}`, { method: "POST" });
      if (action === "cancel")
        navigate(`/shows/${booking.show.id}?seats=${seatList(booking).join(",")}`);
      else
        reload();
    }
    catch {
      // `api` has already said why. The booking may have moved on, so look again.
      reload();
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page__head">
        <h1>Your seats are held</h1>
        <p className="clock" data-low={left < 60 || undefined} role="timer">
          {`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}
        </p>
      </div>

      <div className="card checkout">
        <Poster movie={booking.movie} />
        <div>
          <h2>{booking.movie.title}</h2>
          <p>{`${day(booking.show.startsAt)}, ${time(booking.show.startsAt)}`}</p>
          <p className="muted">{`${booking.theatre.name}, ${booking.screen.name}`}</p>

          <table className="bill">
            <tbody>
              {booking.seats.map(seat => (
                <tr key={`${seat.row}${seat.number}`}>
                  <th scope="row">{`Seat ${seat.row}${seat.number}`}</th>
                  <td>{money(seat.price)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>{money(booking.totalAmount)}</td>
              </tr>
            </tfoot>
          </table>

          <div className="actions">
            <button type="button" className="button button--primary" disabled={busy || left === 0} onClick={() => act("confirm")}>
              {`Pay ${money(booking.totalAmount)}`}
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => act("cancel")}>
              Change seats
            </button>
          </div>
          <p className="muted small">Test mode: no payment provider is connected, so no money is taken.</p>
        </div>
      </div>
    </>
  );
}

const HEADING = {
  cancelled: "This booking was cancelled",
  confirmed: "You're booked",
  expired: "This hold ran out",
  held: "",
} as const;

function Ticket({ booking, reload }: { booking: Booking; reload: () => void }) {
  const [sure, setSure] = useState(false);
  const valid = booking.status === "confirmed";
  const upcoming = new Date(booking.show.startsAt).getTime() > Date.now();

  async function cancel() {
    try {
      await api(`/bookings/${booking.id}/cancel`, { method: "POST" });
      toast("Booking cancelled. Your seats are back on sale.", "success");
    }
    catch {
      /* toasted by `api` */
    }
    setSure(false);
    reload();
  }

  return (
    <>
      <h1>{booking.checkedInAt ? "Enjoy the film" : HEADING[booking.status]}</h1>

      <article className="ticket" data-void={!valid || undefined}>
        <div className="ticket__main">
          <h2>{booking.movie.title}</h2>
          <dl>
            <div>
              <dt>Date</dt>
              <dd>{day(booking.show.startsAt)}</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>{time(booking.show.startsAt)}</dd>
            </div>
            <div>
              <dt>Screen</dt>
              <dd>{booking.screen.name}</dd>
            </div>
            <div>
              <dt>{booking.seats.length === 1 ? "Seat" : "Seats"}</dt>
              <dd>{seatList(booking).join(", ")}</dd>
            </div>
          </dl>
          <p>{`${booking.theatre.name}, ${booking.theatre.address}, ${booking.theatre.city}`}</p>
        </div>
        <div className="ticket__stub">
          {valid
            ? (
                <>
                  {/* A link, so any phone camera opens the gate page for signed-in staff. */}
                  <QrCode
                    label={`Entry code ${booking.code}`}
                    value={`${window.location.origin}/manage/check-in?code=${booking.code}`}
                  />
                  <code>{booking.code}</code>
                  {booking.checkedInAt && <span>{`Used at ${time(booking.checkedInAt)}`}</span>}
                </>
              )
            : <strong>Not valid</strong>}
        </div>
      </article>

      <div className="actions">
        {booking.status === "expired" && (
          <Link className="button button--primary" to={`/shows/${booking.show.id}?seats=${seatList(booking).join(",")}`}>
            Try for the same seats
          </Link>
        )}
        <Link className="button" to="/bookings">All my tickets</Link>
        {valid && upcoming && !booking.checkedInAt && (
          sure
            ? (
                <>
                  <button type="button" className="button button--danger" onClick={cancel}>
                    Yes, cancel this booking
                  </button>
                  <button type="button" className="button" onClick={() => setSure(false)}>Keep it</button>
                </>
              )
            : (
                <button type="button" className="button button--danger" onClick={() => setSure(true)}>
                  Cancel booking
                </button>
              )
        )}
      </div>
    </>
  );
}
