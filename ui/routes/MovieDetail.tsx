import type { Movie, MovieShow } from "@/lib/types";

import { useState } from "react";
import { Link, useParams } from "react-router";

import Poster from "@/components/Poster";
import { day, money, runtime, time } from "@/lib/format";
import { useApi } from "@/lib/use-api";

export default function MovieDetail() {
  const { id } = useParams();
  const { data, error } = useApi<{ movie: Movie; shows: MovieShow[] }>(`/movies/${id}`);
  const [chosenDay, setChosenDay] = useState<null | string>(null);
  const [city, setCity] = useState("");

  if (!data)
    return <section className="page"><p className="note">{error ?? "Loading…"}</p></section>;

  const { movie, shows } = data;
  const cities = [...new Set(shows.map(show => show.city))].sort();
  const inCity = shows.filter(show => !city || show.city === city);
  const days = [...new Set(inCity.map(show => day(show.startsAt)))];
  const activeDay = chosenDay && days.includes(chosenDay) ? chosenDay : days[0];
  const today = inCity.filter(show => day(show.startsAt) === activeDay);
  const theatres = [...new Set(today.map(show => show.theatreId))];

  return (
    <section className="page film">
      <div className="film__poster"><Poster movie={movie} /></div>

      <div className="film__body">
        <h1>{movie.title}</h1>
        <p className="film__facts">
          {[movie.certificate, runtime(movie.runtimeMinutes), movie.genre, movie.language].join(", ")}
        </p>
        <p className="film__synopsis">{movie.synopsis}</p>

        <div className="page__head">
          <h2>Showtimes</h2>
          {cities.length > 1 && (
            <label className="inline-field">
              City
              <select className="input" value={city} onChange={event => setCity(event.target.value)}>
                <option value="">All cities</option>
                {cities.map(each => <option key={each}>{each}</option>)}
              </select>
            </label>
          )}
        </div>

        {days.length === 0 && (
          <p className="note">No shows are scheduled in the next two weeks. Check back soon.</p>
        )}

        <div className="tabs" role="group" aria-label="Day">
          {days.map(each => (
            <button
              key={each}
              type="button"
              aria-pressed={each === activeDay}
              onClick={() => setChosenDay(each)}
            >
              {each}
            </button>
          ))}
        </div>

        {theatres.map((theatreId) => {
          const here = today.filter(show => show.theatreId === theatreId);
          return (
            <div className="venue" key={theatreId}>
              <h3>
                {here[0]!.theatreName}
                <span>{here[0]!.city}</span>
              </h3>
              <ul>
                {here.map(show => (
                  <li key={show.id}>
                    <Link className="showtime" to={`/shows/${show.id}`}>
                      <b>{time(show.startsAt)}</b>
                      <span>{`${show.screenName}, ${show.format}`}</span>
                      <span>{`From ${money(Math.min(show.priceStandard, show.pricePremium, show.priceRecliner))}`}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
