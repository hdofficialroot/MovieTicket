import type { FilmScene } from "@/lib/types";

import { useEffect, useRef } from "react";

import { drawFilm } from "@/lib/film-scenes";

/** A film's picture. Still for a poster, or moving when it is up on a screen. */
export default function FilmArt({
  className,
  height,
  playing = false,
  scene,
  width,
}: {
  className?: string;
  height: number;
  playing?: boolean;
  scene: FilmScene;
  width: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = !playing || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let drawnAt = 0;

    const draw = (now: number) => {
      if (still || now - drawnAt > 33) {
        drawnAt = now;
        drawFilm(ctx, scene, width, height, still ? 24 : now / 1000 + 20);
      }
      if (!still)
        frame = requestAnimationFrame(draw);
    };

    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [height, playing, scene, width]);

  return <canvas ref={ref} className={className} width={width} height={height} aria-hidden="true" />;
}
