import type { SeatMapData } from "@/lib/types";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";

import AuditoriumView from "@/components/AuditoriumView";
import SeatMap from "@/components/SeatMap";
import { api, ApiError } from "@/lib/api";
import { day, money, time } from "@/lib/format";
import { describeView, layoutSeats, seatId, viewFrom } from "@/lib/seat-geometry";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/use-session";

const MAX_SEATS = 8;

export default function SeatPicker() {
  const { id } = useParams();
  const { data, error, reload } = useApi<SeatMapData>(`/shows/${id}`);

  // Someone else has been buying while this tab was in the background.
  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  if (!data) {
    return (
      <main className="hall hall--empty">
        <p>{error ?? "Finding your screen…"}</p>
        {error && <Link className="button button--quiet" to="/">Back to movies</Link>}
      </main>
    );
  }

  return <Picker data={data} reload={reload} />;
}

function Picker({ data, reload }: { data: SeatMapData; reload: () => void }) {
  const { movie, screen, show, theatre } = data;
  const session = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [hovered, setHovered] = useState<null | string>(null);
  const [busy, setBusy] = useState(false);

  // A refresh returns a new but equal layout. Rebuilding the room for it would throw the
  // viewer out of their seat, so it is keyed on the screen rather than the object.
  // eslint-disable-next-line react/exhaustive-deps
  const layout = useMemo(() => screen.layout, [screen.id]);
  const seats = useMemo(
    () => new Map(layoutSeats(layout).map(seat => [seat.id, seat])),
    [layout],
  );
  const taken = useMemo(() => new Set(data.taken.map(seatId)), [data.taken]);

  // In the URL, so the choice survives signing in, a reload, or being sent to a friend.
  const wanted = params.get("seats") ?? "";
  const selected = useMemo(
    () => wanted.split(",").filter(each => seats.has(each) && !taken.has(each)).slice(0, MAX_SEATS),
    [seats, taken, wanted],
  );
  const [sittingIn, setSittingIn] = useState<null | string>(selected.at(-1) ?? null);

  const prices = {
    standard: show.priceStandard,
    premium: show.pricePremium,
    recliner: show.priceRecliner,
  };
  const total = selected.reduce((sum, each) => sum + prices[seats.get(each)!.tier], 0);

  const setSelected = useCallback(
    (next: string[]) => setParams(next.length ? { seats: next.join(",") } : {}, { replace: true }),
    [setParams],
  );

  function pick(seat: string) {
    if (selected.includes(seat)) {
      const rest = selected.filter(each => each !== seat);
      setSelected(rest);
      if (sittingIn === seat)
        setSittingIn(rest.at(-1) ?? null);
      return;
    }
    if (selected.length === MAX_SEATS) {
      toast(`You can book up to ${MAX_SEATS} seats at a time.`);
      return;
    }
    setSelected([...selected, seat]);
    setSittingIn(seat);
  }

  async function hold() {
    if (!session) {
      navigate("/login", { state: { from: location.pathname + location.search } });
      return;
    }

    setBusy(true);
    try {
      const { id } = await api<{ id: number }>("/bookings", {
        method: "POST",
        body: JSON.stringify({
          showId: show.id,
          seats: selected.map((each) => {
            const { number, row } = seats.get(each)!;
            return { number, row };
          }),
        }),
      });
      navigate(`/bookings/${id}`);
    }
    catch (cause) {
      // `api` has said what went wrong. On a clash, show who got there first.
      if (cause instanceof ApiError && cause.status === 409)
        reload();
      if (cause instanceof ApiError && cause.status === 401)
        navigate("/login", { state: { from: location.pathname + location.search } });
      setBusy(false);
    }
  }

  const seat = sittingIn ? seats.get(sittingIn) : undefined;
  const view = seat && viewFrom(seat, layout);
  const started = new Date(show.startsAt).getTime() <= Date.now();

  return (
    <main className="hall">
      <section className="hall__stage" aria-label="View of the auditorium">
        <AuditoriumView
          imageUrl={movie.backdropUrl ?? movie.posterUrl}
          highlighted={hovered}
          label={view
            ? `View of the screen from seat ${sittingIn}. ${describeView(view)}`
            : `${screen.name} seen from above and behind`}
          layout={layout}
          onHover={setHovered}
          onPick={pick}
          scene={movie.scene}
          selected={selected}
          sittingIn={sittingIn}
          taken={taken}
        />

        <Link className="hall__back" to={`/movies/${movie.id}`}>
          <span aria-hidden="true">←</span>
          {" "}
          {movie.title}
        </Link>

        {seat && (
          <button type="button" className="button button--quiet hall__rise" onClick={() => setSittingIn(null)}>
            Whole room
          </button>
        )}

        {seat && view
          ? (
              <div className="view" aria-live="polite">
                <div className="view__seat">{sittingIn}</div>
                <div className="view__text">
                  <p>{describeView(view)}</p>
                  <dl>
                    <div>
                      <dt>To screen</dt>
                      <dd>{`${view.distance.toFixed(1)} m`}</dd>
                    </div>
                    <div>
                      <dt>Screen fills</dt>
                      <dd>{`${Math.round(view.width)}°`}</dd>
                    </div>
                    <div>
                      <dt>{view.tilt >= 0 ? "Look up" : "Look down"}</dt>
                      <dd>{`${Math.abs(Math.round(view.tilt))}°`}</dd>
                    </div>
                  </dl>
                </div>
              </div>
            )
          : <p className="hall__hint">Tap a seat to sit in it</p>}
      </section>

      <section className="hall__desk" aria-label="Choose seats">
        <header className="hall__show">
          <h1>{movie.title}</h1>
          <p>{`${day(show.startsAt)}, ${time(show.startsAt)}`}</p>
          <p>{`${theatre.name}, ${theatre.city} / ${screen.name}, ${screen.format}`}</p>
        </header>

        <SeatMap
          highlighted={hovered}
          layout={layout}
          onHover={setHovered}
          onPick={pick}
          prices={prices}
          selected={selected}
          taken={taken}
        />

        <footer className="hall__pay">
          <div className="hall__chosen">
            {selected.length === 0
              ? <p>No seats chosen yet</p>
              : selected.map(each => (
                  <span className="chip" key={each} data-on={each === sittingIn || undefined}>
                    <button type="button" onClick={() => setSittingIn(each)} aria-label={`See the view from ${each}`}>
                      {each}
                    </button>
                    <button type="button" onClick={() => pick(each)} aria-label={`Remove ${each}`}>×</button>
                  </span>
                ))}
          </div>
          <button
            type="button"
            className="button button--accent"
            disabled={selected.length === 0 || busy || started}
            onClick={hold}
          >
            {started ? "This show has started" : busy ? "Holding…" : total ? `Hold seats, ${money(total)}` : "Hold seats"}
          </button>
        </footer>
      </section>
    </main>
  );
}
