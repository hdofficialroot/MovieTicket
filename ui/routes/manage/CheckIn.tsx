import type { Booking } from "@/lib/types";

import { useState } from "react";
import { useSearchParams } from "react-router";

import { api } from "@/lib/api";
import { day, time } from "@/lib/format";

type Outcome = { booking: Booking } | { refused: string };

/**
 * The gate. A ticket's QR code links here with `?code=`, so a phone camera is the scanner.
 *
 * Arriving with a code fills the box but does not admit anyone: a page that used up a ticket
 * just by loading would do it again on refresh, and link previews would do it for you.
 */
export default function CheckIn() {
  const [params, setParams] = useSearchParams();
  const [code, setCode] = useState(params.get("code") ?? "");
  const [outcome, setOutcome] = useState<null | Outcome>(null);
  const [busy, setBusy] = useState(false);

  async function admit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const booking = await api<Booking>("/bookings/check-in", {
        method: "POST",
        body: JSON.stringify({ code }),
        silent: true,
      });
      setOutcome({ booking });
      setCode("");
      setParams({}, { replace: true });
    }
    catch (cause) {
      setOutcome({ refused: (cause as Error).message });
    }
    setBusy(false);
  }

  return (
    <section className="page page--narrow">
      <h1>Check-in</h1>
      <form className="card stack" onSubmit={admit}>
        <label className="field">
          Ticket code
          <input
            className="input input--code"
            value={code}
            onChange={event => setCode(event.target.value.toUpperCase())}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={12}
            autoFocus
            required
          />
          <span className="muted small">Scan the QR code with your phone's camera, or type the code under it.</span>
        </label>
        <button className="button button--primary" type="submit" disabled={busy}>Admit</button>
      </form>

      <div role="status">
        {outcome && ("booking" in outcome
          ? (
              <div className="verdict" data-ok>
                <h2>{`Admit ${outcome.booking.seats.length}`}</h2>
                <p>{outcome.booking.seats.map(seat => `${seat.row}${seat.number}`).join(", ")}</p>
                <p>{`${outcome.booking.movie.title}, ${outcome.booking.screen.name}`}</p>
                {/* The API admits any day's ticket; whoever is at the door sees the date. */}
                <p>{`${day(outcome.booking.show.startsAt)}, ${time(outcome.booking.show.startsAt)}`}</p>
              </div>
            )
          : (
              <div className="verdict">
                <h2>Don't admit</h2>
                <p>{outcome.refused}</p>
              </div>
            ))}
      </div>
    </section>
  );
}
