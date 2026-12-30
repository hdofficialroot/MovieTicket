import type { ScreenLayout, SeatRef, SeatTier } from "./types";

/**
 * Where every seat is, in metres, and what can be seen from it.
 *
 * The screen stands at z = 0 and the audience sits at +z looking towards -z, so seat 1 is on
 * the left as you face the screen, in the 3D view and on the flat map alike.
 */
export type Seat = SeatRef & {
  /** Height of the step this seat stands on. */
  floor: number;
  id: string;
  tier: SeatTier;
  x: number;
  z: number;
};

export const SEAT_PITCH: Record<SeatTier, number> = {
  standard: 0.56,
  premium: 0.6,
  recliner: 0.76,
};

export const AISLE = 1.1;

/** Eye height of a seated adult, above the step. */
const EYE_HEIGHT = 1.17;

export const seatId = (seat: SeatRef) => `${seat.row}${seat.number}`;

export function layoutSeats(layout: ScreenLayout): Seat[] {
  return layout.rows.flatMap((row, rowIndex) => {
    const pitch = SEAT_PITCH[row.tier];
    const count = row.blocks.reduce((sum, block) => sum + block, 0);
    const width = count * pitch + (row.blocks.length - 1) * AISLE;

    let x = -width / 2 + pitch / 2;
    let number = 0;

    return row.blocks.flatMap((block) => {
      const seats = Array.from({ length: block }, () => {
        number += 1;
        const seat: Seat = {
          id: seatId({ row: row.label, number }),
          row: row.label,
          number,
          tier: row.tier,
          x,
          floor: rowIndex * layout.rowRise,
          z: layout.firstRow + rowIndex * layout.rowPitch,
        };
        x += pitch;
        return seat;
      });
      x += AISLE;
      return seats;
    });
  });
}

export const eyeOf = (seat: Seat) => ({ x: seat.x, y: seat.floor + EYE_HEIGHT, z: seat.z });

const degrees = (radians: number) => (radians * 180) / Math.PI;

export type SeatView = {
  /** Metres to the middle of the screen. */
  distance: number;
  /** How far the head tips back to face the middle of the screen. Negative is down. */
  tilt: number;
  /** Degrees off the screen's centre line. */
  offAxis: number;
  /** Horizontal angle the screen fills. */
  width: number;
};

export function viewFrom(seat: Seat, layout: ScreenLayout): SeatView {
  const eye = eyeOf(seat);
  const half = layout.screenWidth / 2;
  const rise = layout.screenBottom + layout.screenHeight / 2 - eye.y;

  return {
    distance: Math.hypot(eye.x, rise, eye.z),
    tilt: degrees(Math.atan2(rise, Math.hypot(eye.x, eye.z))),
    offAxis: degrees(Math.atan2(Math.abs(eye.x), eye.z)),
    width: degrees(Math.atan2(half - eye.x, eye.z) + Math.atan2(half + eye.x, eye.z)),
  };
}

/** One plain sentence. The biggest drawback wins, because that is what people regret. */
export function describeView(view: SeatView): string {
  if (view.tilt > 18)
    return "Close enough that you'll be looking up all film.";
  if (view.offAxis > 28)
    return "Off to the side, so the picture will look angled.";
  if (view.width > 70)
    return "The screen fills your vision edge to edge.";
  if (view.width > 48)
    return "Big picture, and you can still take it all in.";
  if (view.width > 34)
    return "Comfortable. The whole screen without moving your head.";
  return "Set well back, with the full room in view.";
}
