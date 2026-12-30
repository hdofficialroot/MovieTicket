import type { FilmScene, Movie } from "@/lib/types";

import { useState } from "react";

import Poster from "@/components/Poster";
import { api } from "@/lib/api";
import { runtime } from "@/lib/format";
import { toast } from "@/lib/toast";
import { useApi } from "@/lib/use-api";

const SCENES: FilmScene[] = ["dunes", "orbit", "monsoon", "ocean", "forest", "highway"];

export default function ManageMovies() {
  const { data, error, reload } = useApi<{ items: Movie[] }>("/movies?all=true");
  const [editing, setEditing] = useState<"new" | null | number>(null);

  async function setListed(movie: Movie, isActive: boolean) {
    try {
      await api(`/movies/${movie.id}`, { method: "PATCH", body: JSON.stringify({ isActive }) });
      reload();
    }
    catch {
      /* toasted by `api` */
    }
  }

  const close = () => {
    setEditing(null);
    reload();
  };

  return (
    <section className="page">
      <div className="page__head">
        <h1>Catalogue</h1>
        <button type="button" className="button button--primary" onClick={() => setEditing("new")}>Add a movie</button>
      </div>

      {editing === "new" && <MovieForm onClose={close} />}
      {!data && <p className="note">{error ?? "Loading…"}</p>}

      <ul className="rows">
        {data?.items.map(movie => (
          <li key={movie.id}>
            {editing === movie.id
              ? <MovieForm movie={movie} onClose={close} />
              : (
                  <div className="booking-row" data-void={!movie.isActive || undefined}>
                    <Poster movie={movie} />
                    <div>
                      <h2>{movie.title}</h2>
                      <p className="muted">
                        {[movie.genre, movie.language, movie.certificate, runtime(movie.runtimeMinutes)].join(", ")}
                      </p>
                    </div>
                    <div className="actions">
                      <button type="button" className="button" onClick={() => setEditing(movie.id)}>Edit</button>
                      <button type="button" className="button" onClick={() => setListed(movie, !movie.isActive)}>
                        {movie.isActive ? "Unlist" : "List again"}
                      </button>
                    </div>
                  </div>
                )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function MovieForm({ movie, onClose }: { movie?: Movie; onClose: () => void }) {
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(movie ? `/movies/${movie.id}` : "/movies", {
        method: movie ? "PATCH" : "POST",
        body: JSON.stringify({
          ...values,
          runtimeMinutes: Number(values.runtimeMinutes),
          posterUrl: values.posterUrl || null,
          backdropUrl: values.backdropUrl || null,
        }),
      });
      toast(movie ? "Movie saved" : "Movie added", "success");
      onClose();
    }
    catch {
      /* toasted by `api` */
    }
  }

  return (
    <form className="card form-grid" onSubmit={save}>
      <label className="field">
        Title
        <input className="input" name="title" defaultValue={movie?.title} maxLength={120} required />
      </label>
      <label className="field">
        Genre
        <input className="input" name="genre" defaultValue={movie?.genre} maxLength={60} required />
      </label>
      <label className="field">
        Language
        <input className="input" name="language" defaultValue={movie?.language} maxLength={40} required />
      </label>
      <label className="field">
        Certificate
        <input className="input" name="certificate" defaultValue={movie?.certificate} maxLength={10} required />
      </label>
      <label className="field">
        Runtime (minutes)
        <input className="input" name="runtimeMinutes" type="number" min={1} max={600} defaultValue={movie?.runtimeMinutes} required />
      </label>
      <label className="field">
        Built-in artwork
        <select className="input" name="scene" defaultValue={movie?.scene}>
          {SCENES.map(scene => <option key={scene}>{scene}</option>)}
        </select>
      </label>
      <label className="field">
        Poster image link (optional)
        <input className="input" name="posterUrl" type="url" pattern="https://.*" placeholder="https://" defaultValue={movie?.posterUrl ?? ""} />
      </label>
      <label className="field">
        Picture for the 3D screen (optional)
        <input className="input" name="backdropUrl" type="url" pattern="https://.*" placeholder="https://" defaultValue={movie?.backdropUrl ?? ""} />
      </label>
      <label className="field field--wide">
        Synopsis
        <textarea className="input" name="synopsis" rows={3} defaultValue={movie?.synopsis} maxLength={2000} required />
      </label>
      <div className="actions">
        <button className="button button--primary" type="submit">{movie ? "Save changes" : "Add movie"}</button>
        <button className="button" type="button" onClick={onClose}>Close</button>
      </div>
    </form>
  );
}
