import type { ScreenLayout, SeatTier } from "@/lib/types";

import { useEffect, useMemo, useRef, useState } from "react";

import { money } from "@/lib/format";
import { seatId } from "@/lib/seat-geometry";

/**
 * The flat map: one real button per seat, so it works by touch, mouse, keyboard and screen
 * reader whether or not the 3D view does.
 *
 * Only one seat is in the tab order at a time and the arrow keys move between them.
 * Otherwise getting past the map would take a hundred and fifty presses of Tab.
 */
export default function SeatMap({
  highlighted,
  layout,
  onHover,
  onPick,
  prices,
  selected,
  taken,
}: {
  highlighted: null | string;
  layout: ScreenLayout;
  onHover: (seatId: null | string) => void;
  onPick: (seatId: string) => void;
  prices: Record<SeatTier, number>;
  selected: readonly string[];
  taken: ReadonlySet<string>;
}) {
  const [focused, setFocused] = useState(`${layout.rows[0]!.label}1`);

  // On a phone the map is wider than the screen. Open on the middle, where people look first.
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = scrollRef.current!;
    scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2;
  }, [layout]);

  /** Seat ids and gaps per row, and the widest row in columns, to size the seats by. */
  const { columns, rows } = useMemo(() => {
    const rows = layout.rows.map((row) => {
      let number = 0;
      const blocks = row.blocks.map(count =>
        Array.from({ length: count }, () => {
          number += 1;
          return { id: seatId({ row: row.label, number }), number };
        }));
      return { ...row, blocks };
    });
    return {
      rows,
      columns: Math.max(...rows.map(row => row.blocks.flat().length + row.blocks.length - 1)),
    };
  }, [layout]);

  function handleKey(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = {
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
    }[event.key];
    if (!step)
      return;

    event.preventDefault();
    const rowIndex = rows.findIndex(row => row.blocks.flat().some(seat => seat.id === focused));
    const here = rows[rowIndex]!.blocks.flat();
    const next = rows[rowIndex + step[0]!]?.blocks.flat();
    if (!next)
      return;

    // Rows are centred and differ in length, so up and down keep the distance from centre.
    const column = here.findIndex(seat => seat.id === focused) + step[1]!
      + Math.round((next.length - here.length) / 2);
    const target = next[Math.max(0, Math.min(next.length - 1, column))]!;
    setFocused(target.id);
    document.getElementById(`seat-${target.id}`)?.focus();
  }

  return (
    <div className="map" style={{ "--columns": columns } as React.CSSProperties}>
      <div className="map__scroll" ref={scrollRef}>
        <div className="map__plan" onKeyDown={handleKey} role="group" aria-label="Seats, front row first">
          <div className="map__screen" aria-hidden="true">Screen</div>
          {rows.map((row, index) => (
            <div key={row.label}>
              {row.tier !== rows[index - 1]?.tier && (
                <p className={`map__tier tier--${row.tier}`}>
                  <i aria-hidden="true" />
                  {row.tier}
                  <b>{money(prices[row.tier])}</b>
                </p>
              )}
              <div className="map__row">
                <span className="map__label" aria-hidden="true">{row.label}</span>
                {row.blocks.map(block => (
                  <div className="map__block" key={block[0]!.id}>
                    {block.map((seat) => {
                      const isTaken = taken.has(seat.id);
                      return (
                        <button
                          key={seat.id}
                          id={`seat-${seat.id}`}
                          type="button"
                          className={`seat tier--${row.tier}`}
                          data-lit={highlighted === seat.id || undefined}
                          // Not `disabled`: arrow keys still have to be able to cross it.
                          aria-disabled={isTaken}
                          aria-pressed={selected.includes(seat.id)}
                          aria-label={`Row ${row.label} seat ${seat.number}, ${row.tier}, ${isTaken ? "taken" : money(prices[row.tier])}`}
                          tabIndex={focused === seat.id ? 0 : -1}
                          onClick={() => !isTaken && onPick(seat.id)}
                          onFocus={() => {
                            setFocused(seat.id);
                            onHover(isTaken ? null : seat.id);
                          }}
                          onBlur={() => onHover(null)}
                          onMouseEnter={() => onHover(isTaken ? null : seat.id)}
                          onMouseLeave={() => onHover(null)}
                        >
                          {seat.number}
                        </button>
                      );
                    })}
                  </div>
                ))}
                <span className="map__label" aria-hidden="true">{row.label}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
