import type { ManagedTheatre, ScreenLayout, SeatTier } from "@/lib/types";

import { useMemo, useState } from "react";

import AuditoriumView from "@/components/AuditoriumView";
import { api } from "@/lib/api";
import { describeView, layoutSeats, viewFrom } from "@/lib/seat-geometry";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";
import { useSession } from "@/lib/use-session";

export default function ManageTheatres() {
  const isAdmin = useSession()?.role === "admin";
  const { data, error, reload } = useApi<{ items: ManagedTheatre[] }>("/theatres");
  const [building, setBuilding] = useState<null | number>(null);

  async function send(path: string, event: React.FormEvent<HTMLFormElement>, done: string) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      await api(path, {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      toast(done, "success");
      form.reset();
      reload();
    }
    catch {
      /* toasted by `api` */
    }
  }

  return (
    <section className="page">
      <h1>Theatres</h1>

      {isAdmin && (
        <details className="card">
          <summary>Add a theatre</summary>
          <form className="form-grid" onSubmit={event => send("/theatres", event, "Theatre added")}>
            <label className="field">
              Name
              <input className="input" name="name" maxLength={120} required />
            </label>
            <label className="field">
              City
              <input className="input" name="city" maxLength={80} required />
            </label>
            <label className="field">
              Address
              <input className="input" name="address" maxLength={240} required />
            </label>
            <button className="button button--primary" type="submit">Add theatre</button>
          </form>
        </details>
      )}

      {!data && <p className="note">{error ?? "Loading…"}</p>}
      {data?.items.length === 0 && (
        <p className="note">
          {isAdmin ? "No theatres yet. Add the first one above." : "You haven't been given a theatre yet. Ask an admin to assign you."}
        </p>
      )}

      {data?.items.map(theatre => (
        <article className="card stack" key={theatre.id}>
          <div className="page__head">
            <div>
              <h2>{theatre.name}</h2>
              <p className="muted">{`${theatre.address}, ${theatre.city}`}</p>
            </div>
            <button type="button" className="button" onClick={() => setBuilding(building === theatre.id ? null : theatre.id)}>
              {building === theatre.id ? "Close" : "Add a screen"}
            </button>
          </div>

          <ul className="screens">
            {theatre.screens.map(screen => (
              <li key={screen.id}>
                <b>{screen.name}</b>
                <span>{`${screen.format}, ${layoutSeats(screen.layout).length} seats`}</span>
                <span>{`${screen.layout.screenWidth} × ${screen.layout.screenHeight} m`}</span>
              </li>
            ))}
            {theatre.screens.length === 0 && <li className="muted">No screens yet</li>}
          </ul>

          {isAdmin && (
            <form className="inline-form" onSubmit={event => send(`/theatres/${theatre.id}/manager`, event, "Manager assigned")}>
              <label className="field">
                {`Manager: ${theatre.managerEmail ?? "none"}`}
                <input className="input" name="email" type="email" placeholder="Email of an existing account" required />
              </label>
              <button className="button" type="submit">Assign</button>
            </form>
          )}

          {building === theatre.id && (
            <ScreenBuilder
              theatreId={theatre.id}
              onDone={() => {
                setBuilding(null);
                reload();
              }}
            />
          )}
        </article>
      ))}
    </section>
  );
}

const FIELDS = [
  ["screenWidth", "Screen width (m)", 11, 3, 40, 0.1],
  ["screenHeight", "Screen height (m)", 4.6, 1.5, 30, 0.1],
  ["screenBottom", "Screen off the floor (m)", 1.1, 0, 5, 0.1],
  ["firstRow", "Screen to first row (m)", 5, 2, 30, 0.1],
  ["rowPitch", "Row spacing (m)", 1.1, 0.7, 3, 0.05],
  ["rowRise", "Step between rows (m)", 0.3, 0, 1, 0.05],
  ["standard", "Standard rows", 4, 0, 12, 1],
  ["premium", "Premium rows", 3, 0, 12, 1],
  ["recliner", "Recliner rows", 1, 0, 2, 1],
  ["side", "Seats each side", 3, 0, 12, 1],
  ["centre", "Seats in the middle", 8, 1, 24, 1],
] as const;

type Plan = Record<(typeof FIELDS)[number][0], number>;

const START = Object.fromEntries(FIELDS.map(([name, , value]) => [name, value])) as Plan;

function toLayout(plan: Plan): ScreenLayout {
  const block = (tier: SeatTier) => {
    // Recliners are a third wider, so fewer of them line up with the same aisles.
    const fit = (seats: number) =>
      tier === "recliner" ? Math.max(1, Math.round(seats * 0.74)) : seats;
    return plan.side > 0
      ? [fit(plan.side), fit(plan.centre), fit(plan.side)]
      : [fit(plan.centre)];
  };
  const tiers = (["standard", "premium", "recliner"] as const).flatMap(tier =>
    Array.from<SeatTier>({ length: plan[tier] }).fill(tier));

  return {
    screenWidth: plan.screenWidth,
    screenHeight: plan.screenHeight,
    screenBottom: plan.screenBottom,
    firstRow: plan.firstRow,
    rowPitch: plan.rowPitch,
    rowRise: plan.rowRise,
    rows: tiers.map((tier, index) => ({
      tier,
      label: String.fromCharCode(65 + index),
      blocks: block(tier),
    })),
  };
}

/** Whether every number is one the API would accept, so the preview never builds nonsense. */
function isBuildable(plan: Plan) {
  return plan.standard + plan.premium + plan.recliner > 0
    && FIELDS.every(([name, , , min, max]) => plan[name] >= min && plan[name] <= max);
}

/** Measurements in, a room you can sit in out, before any of it is saved. */
function ScreenBuilder({ onDone, theatreId }: { onDone: () => void; theatreId: number }) {
  const [plan, setPlan] = useState(START);
  const [preview, setPreview] = useState(START);
  const [sittingIn, setSittingIn] = useState<null | string>(null);

  const layout = useMemo(() => toLayout(preview), [preview]);
  const seats = useMemo(() => layoutSeats(layout), [layout]);
  const seat = seats.find(each => each.id === sittingIn);

  function change(name: keyof Plan, value: number) {
    const next = { ...plan, [name]: value };
    setPlan(next);
    if (isBuildable(next)) {
      setPreview(next);
      setSittingIn(null);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api(`/theatres/${theatreId}/screens`, {
        method: "POST",
        body: JSON.stringify({ name: form.get("name"), format: form.get("format"), layout }),
      });
      toast("Screen added", "success");
      onDone();
    }
    catch {
      /* toasted by `api` */
    }
  }

  return (
    <form className="builder" onSubmit={save}>
      <div className="form-grid">
        <label className="field">
          Name
          <input className="input" name="name" placeholder="Screen 3" maxLength={60} required />
        </label>
        <label className="field">
          Format
          <input className="input" name="format" defaultValue="2D" maxLength={20} required />
        </label>
        {FIELDS.map(([name, label, , min, max, step]) => (
          <label className="field" key={name}>
            {label}
            <input
              className="input"
              type="number"
              min={min}
              max={max}
              step={step}
              value={Number.isNaN(plan[name]) ? "" : plan[name]}
              onChange={event => change(name, event.target.valueAsNumber)}
              required
            />
          </label>
        ))}
      </div>
      <div className="builder__room">
        <AuditoriumView
          label="Preview of the auditorium"
          layout={layout}
          onPick={setSittingIn}
          scene="dunes"
          sittingIn={sittingIn}
        />
      </div>
      <div className="page__head">
        <p className="muted">
          {seat
            ? `${seat.id}: ${describeView(viewFrom(seat, layout))}`
            : `${seats.length} seats. Tap one to check its view.`}
        </p>
        {seat && <button type="button" className="button" onClick={() => setSittingIn(null)}>See the whole room</button>}
        <button className="button button--primary" type="submit" disabled={!isBuildable(plan)}>Save screen</button>
      </div>
    </form>
  );
}
