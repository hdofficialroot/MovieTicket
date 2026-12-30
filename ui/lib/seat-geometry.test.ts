import type { ScreenLayout } from "./types.ts";
import assert from "node:assert/strict";
// eslint-disable-next-line test/no-import-node-test -- Node's runner is the only one installed here
import { it } from "node:test";

import { eyeOf, layoutSeats, viewFrom } from "./seat-geometry.ts";

const layout: ScreenLayout = {
  screenWidth: 10,
  screenHeight: 4,
  screenBottom: 1,
  firstRow: 5,
  rowPitch: 1,
  rowRise: 0.3,
  rows: [
    { label: "A", tier: "standard", blocks: [2, 3, 2] },
    { label: "B", tier: "recliner", blocks: [1] },
  ],
};

const seats = layoutSeats(layout);
const seat = (id: string) => seats.find(each => each.id === id)!;

it("numbers run left to right and rows are centred", () => {
  assert.deepEqual(seats.map(each => each.id), ["A1", "A2", "A3", "A4", "A5", "A6", "A7", "B1"]);
  assert.ok(seat("A1").x < seat("A7").x);
  assert.ok(Math.abs(seat("A1").x + seat("A7").x) < 1e-9);
  assert.ok(Math.abs(seat("A4").x) < 1e-9);
});

it("rows step back and up", () => {
  assert.equal(seat("B1").z, 6);
  assert.ok(eyeOf(seat("B1")).y > eyeOf(seat("A4")).y);
});

it("a 10 m screen fills 90 degrees from 5 m on the centre line", () => {
  const view = viewFrom(seat("A4"), layout);
  assert.ok(Math.abs(view.width - 90) < 1e-6);
  assert.ok(view.offAxis < 1e-6);
  assert.ok(viewFrom(seat("A1"), layout).width < view.width);
});
