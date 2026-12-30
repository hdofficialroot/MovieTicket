import type { Movie } from "@/lib/types";

import { useState } from "react";

import FilmArt from "./FilmArt";

/** The movie's own poster, or one set from its built-in artwork and title. */
export default function Poster({ movie }: { movie: Pick<Movie, "posterUrl" | "scene" | "title"> }) {
  // Posters live on someone else's server. If one goes missing, set a poster instead.
  const [broken, setBroken] = useState<null | string>(null);

  return (
    <div className="poster">
      {movie.posterUrl && movie.posterUrl !== broken
        ? <img src={movie.posterUrl} alt="" loading="lazy" onError={() => setBroken(movie.posterUrl)} />
        : (
            <>
              <FilmArt scene={movie.scene} width={400} height={600} />
              <span className="poster__title" aria-hidden="true">{movie.title}</span>
            </>
          )}
    </div>
  );
}
