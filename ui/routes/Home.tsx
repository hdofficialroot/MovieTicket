import type { Movie } from "@/lib/types";

import { useState } from "react";
import { Link } from "react-router";

import FilmArt from "@/components/FilmArt";
import Poster from "@/components/Poster";
import { runtime } from "@/lib/format";
import { useApi } from "@/lib/use-api";

export default function Home() {
  const { data, error, reload } = useApi<{ items: Movie[] }>("/movies");
  const [showing, setShowing] = useState<null | number>(null);
  const [language, setLanguage] = useState("All");

  const movies = data?.items ?? [];
  const feature = movies.find(movie => movie.id === showing) ?? movies[0];
  const languages = ["All", ...new Set(movies.map(movie => movie.language))];
  const listed = movies.filter(movie => language === "All" || movie.language === language);

  return (
    <>
      <section className="marquee">
        <div className="marquee__screen" data-poster={(feature?.posterUrl && !feature.backdropUrl) ? "" : undefined}>
          {feature && (
            <>
              {feature.backdropUrl
                ? <img src={feature.backdropUrl} alt="" />
                : feature.posterUrl
                  ? (
                      <>
                        <img className="marquee__wash" src={feature.posterUrl} alt="" />
                        <img className="marquee__poster" src={feature.posterUrl} alt="" />
                      </>
                    )
                  : <FilmArt scene={feature.scene} width={1200} height={502} playing />}
              <div className="marquee__title" aria-hidden="true">
                <p>{feature.title}</p>
                <small>{[feature.certificate, runtime(feature.runtimeMinutes), feature.language].join(", ")}</small>
              </div>
            </>
          )}
        </div>
        <div className="marquee__seats" aria-hidden="true" />
        <div className="marquee__pitch">
          <h1>Sit in the seat before you book it.</h1>
          <div>
            <p>Every screen here is built to scale. Tap a seat and look at the film from exactly there.</p>
            {feature && (
              <Link className="button button--accent" to={`/movies/${feature.id}`}>
                {`Book ${feature.title}`}
              </Link>
            )}
          </div>
        </div>
      </section>

      <section className="page">
        <div className="page__head">
          <h2>Now showing</h2>
          {languages.length > 2 && (
            <div className="tabs" role="group" aria-label="Language">
              {languages.map(each => (
                <button
                  key={each}
                  type="button"
                  aria-pressed={language === each}
                  onClick={() => setLanguage(each)}
                >
                  {each}
                </button>
              ))}
            </div>
          )}
        </div>

        {error && (
          <p className="note">
            {error}
            {" "}
            <button type="button" className="link" onClick={reload}>Try again</button>
          </p>
        )}
        {data && movies.length === 0 && <p className="note">Nothing is showing yet.</p>}

        <ul className="posters">
          {listed.map(movie => (
            <li key={movie.id}>
              {/* Pointing at a poster puts that film up on the big screen. */}
              <Link
                to={`/movies/${movie.id}`}
                onMouseEnter={() => setShowing(movie.id)}
                onFocus={() => setShowing(movie.id)}
              >
                <Poster movie={movie} />
                <h3>{movie.title}</h3>
                <p>{`${movie.genre}, ${movie.language}`}</p>
                <p>{`${movie.certificate}, ${runtime(movie.runtimeMinutes)}`}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
