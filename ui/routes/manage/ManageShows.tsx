import type { ManagedShow, ManagedTheatre, Movie } from "@/lib/types";

import { useState } from "react";
import { Link } from "react-router";

import { api } from "@/lib/api";
import { day, money, time } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";

export default function ManageShows() {
  const { data, error, reload } = useApi<{ items: ManagedShow[] }>("/shows");
  const { data: theatres } = useApi<{ items: ManagedTheatre[] }>("/theatres");
  const { data: movies } = useApi<{ items: Movie[] }>("/movies");
  const [busy, setBusy] = useState(false);

  const shows = data?.items ?? [];
  const sold = shows.reduce((sum, show) => sum + show.seatsSold, 0);
  const capacity = shows.reduce((sum, show) => sum + show.capacity, 0);
  const revenue = shows.reduce((sum, show) => sum + show.revenue, 0);

  async function add(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const paise = (name: string) => Math.round(Number(form.get(name)) * 100);
    setBusy(true);
    try {
      await api("/shows", {
        method: "POST",
        body: JSON.stringify({
          movieId: Number(form.get("movieId")),
          screenId: Number(form.get("screenId")),
          startsAt: new Date(String(form.get("startsAt"))).toISOString(),
          priceStandard: paise("standard"),
          pricePremium: paise("premium"),
          priceRecliner: paise("recliner"),
        }),
      });
      toast("Show scheduled", "success");
      reload();
    }
    catch {
      /* toasted by `api` */
    }
    setBusy(false);
  }

  async function remove(show: ManagedShow) {
    try {
      await api(`/shows/${show.id}`, { method: "DELETE" });
      toast("Show removed", "success");
    }
    catch {
      /* toasted by `api` */
    }
    reload();
  }

  return (
    <section className="page">
      <h1>Shows</h1>

      {data && (
        <dl className="figures">
          <div>
            <dt>Upcoming shows</dt>
            <dd>{shows.length}</dd>
          </div>
          <div>
            <dt>Seats sold</dt>
            <dd>
              {sold.toLocaleString("en-IN")}
              <small>{` of ${capacity.toLocaleString("en-IN")}`}</small>
            </dd>
          </div>
          <div>
            <dt>Ticket sales</dt>
            <dd>{money(revenue)}</dd>
          </div>
        </dl>
      )}

      <details className="card">
        <summary>Schedule a show</summary>
        <form className="form-grid" onSubmit={add}>
          <label className="field">
            Movie
            <select className="input" name="movieId" required>
              {movies?.items.map(movie => <option key={movie.id} value={movie.id}>{movie.title}</option>)}
            </select>
          </label>
          <label className="field">
            Screen
            <select className="input" name="screenId" required>
              {theatres?.items.map(theatre => (
                <optgroup key={theatre.id} label={theatre.name}>
                  {theatre.screens.map(screen => <option key={screen.id} value={screen.id}>{screen.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
          <label className="field">
            Starts
            <input className="input" name="startsAt" type="datetime-local" required />
          </label>
          {([["standard", 220], ["premium", 320], ["recliner", 550]] as const).map(([tier, price]) => (
            <label className="field" key={tier}>
              {`${tier[0]!.toUpperCase()}${tier.slice(1)} price (₹)`}
              <input className="input" name={tier} type="number" min={0} step="0.01" defaultValue={price} required />
            </label>
          ))}
          <button className="button button--primary" type="submit" disabled={busy}>Schedule show</button>
        </form>
      </details>

      {!data && <p className="note">{error ?? "Loading…"}</p>}
      {data && shows.length === 0 && <p className="note">Nothing scheduled. Add the first show above.</p>}
      {shows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Starts</th>
                <th>Movie</th>
                <th>Screen</th>
                <th>Sold</th>
                <th className="num">Sales</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shows.map(show => (
                <tr key={show.id}>
                  <td>{`${day(show.startsAt)}, ${time(show.startsAt)}`}</td>
                  <td><Link to={`/shows/${show.id}`}>{show.movieTitle}</Link></td>
                  <td>{`${show.theatreName}, ${show.screenName}`}</td>
                  <td>
                    <meter min={0} max={show.capacity} value={show.seatsSold} aria-label="Seats sold" />
                    {` ${show.seatsSold}/${show.capacity}`}
                  </td>
                  <td className="num">{money(show.revenue)}</td>
                  <td className="num">
                    {show.seatsSold === 0 && (
                      <button type="button" className="link" onClick={() => remove(show)}>Remove</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
