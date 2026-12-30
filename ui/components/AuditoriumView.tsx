import type { Auditorium } from "@/lib/auditorium";
import type { FilmScene, ScreenLayout } from "@/lib/types";

import { useEffect, useEffectEvent, useRef, useState } from "react";

const NOBODY: ReadonlySet<string> = new Set();
const NONE: readonly string[] = [];

/** React's side of `lib/auditorium.ts`, loaded on demand because three.js is large. */
export default function AuditoriumView({
  imageUrl = null,
  highlighted = null,
  label,
  layout,
  onHover,
  onPick,
  scene,
  selected = NONE,
  sittingIn,
  taken = NOBODY,
}: {
  /** Shown on the screen in place of the built-in film. */
  imageUrl?: null | string;
  highlighted?: null | string;
  /** What a screen reader hears in place of the picture. */
  label: string;
  layout: ScreenLayout;
  onHover?: (seatId: null | string) => void;
  onPick?: (seatId: string) => void;
  scene: FilmScene;
  selected?: readonly string[];
  sittingIn: null | string;
  taken?: ReadonlySet<string>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<Auditorium | null>(null);
  const [failed, setFailed] = useState(false);

  const handleHover = useEffectEvent((id: null | string) => onHover?.(id));
  const handlePick = useEffectEvent((id: string) => onPick?.(id));
  const initialTaken = useEffectEvent(() => taken);

  useEffect(() => {
    let built: Auditorium | null = null;
    let unmounted = false;

    import("@/lib/auditorium").then(({ createAuditorium }) => {
      if (unmounted)
        return;
      built = createAuditorium(container.current!, {
        imageUrl,
        layout,
        onHover: id => handleHover(id),
        onPick: id => handlePick(id),
        scene,
        taken: initialTaken(),
      });
      setRoom(built);
    }).catch(() => {
      // No WebGL, or the chunk did not load. The flat map still sells tickets.
      if (!unmounted)
        setFailed(true);
    });

    return () => {
      unmounted = true;
      built?.dispose();
      setRoom(null);
    };
  }, [imageUrl, layout, scene]);

  useEffect(() => room?.setTaken(taken), [room, taken]);
  useEffect(() => room?.select(selected), [room, selected]);
  useEffect(() => room?.highlight(highlighted), [room, highlighted]);
  useEffect(() => {
    // Skips the first run at rest, so opening the page does not fly to where it already is.
    if (room && (sittingIn !== null || room.moved()))
      room.sitIn(sittingIn);
  }, [room, sittingIn]);

  return (
    <div className="room" ref={container} role="img" aria-label={label}>
      {!room && (
        <p className="room__status">
          {failed
            ? "The 3D view can't run in this browser. You can still choose seats on the map."
            : "Opening the auditorium…"}
        </p>
      )}
    </div>
  );
}
