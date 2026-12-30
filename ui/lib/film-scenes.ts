import type { FilmScene } from "./types";

/**
 * The films. Each is a small looping picture drawn on a 2D canvas, used three ways: moving
 * on the auditorium's screen, moving behind the home page title, and still on the poster.
 *
 * Drawn rather than filmed so the template ships with no footage or artwork to license. A
 * movie with its own `posterUrl` / `backdropUrl` uses those instead.
 */
type Ctx = CanvasRenderingContext2D;
type Draw = (ctx: Ctx, w: number, h: number, t: number) => void;

/** Stable pseudo-random in 0..1, so a star stays put from one frame to the next. */
function noise(n: number) {
  const value = Math.sin(n * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;

function sky(ctx: Ctx, w: number, h: number, stops: string[]) {
  const gradient = ctx.createLinearGradient(0, 0, 0, h);
  stops.forEach((color, index) => gradient.addColorStop(index / (stops.length - 1), color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
}

function glow(ctx: Ctx, x: number, y: number, radius: number, color: string) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "transparent");
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function disc(ctx: Ctx, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

/** Fills from a curve down to the bottom edge. `at` maps 0..1 across to a y position. */
function ridge(ctx: Ctx, w: number, h: number, color: string, at: (u: number) => number) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let step = 0; step <= 60; step++)
    ctx.lineTo((step / 60) * w, at(step / 60));
  ctx.lineTo(w, h);
  ctx.fill();
}

const dunes: Draw = (ctx, w, h, t) => {
  const unit = Math.min(w, h);
  sky(ctx, w, h, ["#3d1f1c", "#b8405e", "#f58a4b", "#ffd08a"]);
  glow(ctx, w * 0.66, h * 0.44, unit * 0.75, "rgb(255 236 180 / 70%)");
  disc(ctx, w * 0.66, h * 0.44, unit * 0.17, "#fff1cc");

  ridge(ctx, w, h, "#d96a45", u => h * (0.6 + 0.05 * Math.sin(u * 5 + 1)));
  const crest = (u: number) => h * (0.7 + 0.06 * Math.sin(u * 4.2 + 3.4));
  ridge(ctx, w, h, "#9c3b46", crest);

  // The caravan, walking the crest of the middle dune.
  ctx.fillStyle = "#2a1210";
  for (let index = 0; index < 6; index++) {
    const u = wrap(0.12 + index * 0.085 + t * 0.008, 1.1);
    const size = unit * 0.034;
    const x = u * w;
    const y = crest(u) - size * 1.1 + Math.sin(t * 3 + index) * size * 0.05;
    ctx.beginPath();
    ctx.ellipse(x, y - size * 0.3, size * 0.75, size * 0.36, 0, 0, Math.PI * 2);
    ctx.ellipse(x, y - size * 0.7, size * 0.3, size * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(x + size * 0.55, y - size * 1.15, size * 0.16, size * 0.9);
    ctx.fillRect(x + size * 0.55, y - size * 1.2, size * 0.42, size * 0.2);
    for (const leg of [-0.5, -0.3, 0.3, 0.5]) {
      const swing = Math.sin(t * 3 + index + leg * 9) * size * 0.12;
      ctx.fillRect(x + leg * size + swing, y - size * 0.1, size * 0.1, size * 1.25);
    }
  }

  ridge(ctx, w, h, "#4a1c1c", u => h * (0.86 + 0.07 * Math.sin(u * 3.1 + 0.4)));
};

const orbit: Draw = (ctx, w, h, t) => {
  const unit = Math.min(w, h);
  sky(ctx, w, h, ["#050714", "#0b1230", "#13204a"]);
  for (let index = 0; index < 160; index++) {
    const twinkle = 0.45 + 0.55 * Math.abs(Math.sin(t * 0.7 + index));
    ctx.fillStyle = `rgb(220 232 255 / ${twinkle * 100}%)`;
    const size = 1 + noise(index + 9) * unit * 0.004;
    ctx.fillRect(noise(index) * w, noise(index + 500) * h * 0.85, size, size);
  }

  // The planet's limb, lit from the left.
  const radius = Math.max(w, h) * 0.95;
  const cx = w * 0.56;
  const cy = h * 0.66 + radius;
  glow(ctx, cx - w * 0.2, h * 0.7, unit * 0.9, "rgb(80 180 255 / 45%)");
  disc(ctx, cx, cy, radius * 1.012, "#8fd8ff");
  const body = ctx.createLinearGradient(0, h * 0.66, w, h);
  body.addColorStop(0, "#2f86c9");
  body.addColorStop(0.5, "#154a86");
  body.addColorStop(1, "#071a3a");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let index = 0; index < 14; index++) {
    ctx.fillStyle = "rgb(235 246 255 / 14%)";
    ctx.beginPath();
    ctx.ellipse(
      wrap(noise(index + 40) * w * 1.4 + t * w * 0.006, w * 1.4) - w * 0.2,
      h * (0.72 + noise(index + 70) * 0.3),
      w * (0.06 + noise(index) * 0.1),
      h * 0.012,
      -0.08,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();

  // The station.
  ctx.save();
  ctx.translate(w * 0.4 + Math.sin(t * 0.12) * w * 0.02, h * 0.4);
  ctx.rotate(-0.24 + Math.sin(t * 0.1) * 0.05);
  const s = unit * 0.13;
  ctx.fillStyle = "#e4ebf5";
  ctx.fillRect(-s * 1.5, -s * 0.05, s * 3, s * 0.1);
  ctx.fillRect(-s * 0.24, -s * 0.36, s * 0.48, s * 0.72);
  ctx.fillStyle = "#e2a03a";
  for (const side of [-1, 1]) {
    for (const offset of [0.62, 1.12]) {
      ctx.fillRect(side * s * offset - s * 0.2, -s * 0.72, s * 0.4, s * 0.6);
      ctx.fillRect(side * s * offset - s * 0.2, s * 0.12, s * 0.4, s * 0.6);
    }
  }
  if (Math.sin(t * 3) > 0.4)
    disc(ctx, 0, -s * 0.46, s * 0.06, "#ff5b4d");
  ctx.restore();
};

const monsoon: Draw = (ctx, w, h, t) => {
  const unit = Math.min(w, h);
  sky(ctx, w, h, ["#0a1a24", "#12394a", "#2a6a72", "#d79a55"]);
  for (let index = 0; index < 22; index++) {
    const x = (index / 22) * w * 1.05 - w * 0.02;
    const height = h * (0.14 + noise(index + 3) * 0.3);
    const top = h * 0.66 - height;
    ctx.fillStyle = index % 2 ? "#0d2833" : "#123440";
    ctx.fillRect(x, top, w * 0.052, height);
    for (let pane = 0; pane < 8; pane++) {
      if (noise(index * 13 + pane) > 0.5) {
        ctx.fillStyle = "rgb(255 205 120 / 75%)";
        ctx.fillRect(
          x + w * (0.008 + (pane % 2) * 0.022),
          top + h * (0.02 + Math.floor(pane / 2) * 0.045),
          w * 0.01,
          h * 0.016,
        );
      }
    }
  }

  // The night train on its viaduct.
  ctx.fillStyle = "#07151c";
  ctx.fillRect(0, h * 0.66, w, h * 0.34);
  const coach = unit * 0.42;
  const offset = wrap(t * w * 0.05, coach);
  for (let x = -coach * 2 + offset; x < w + coach; x += coach) {
    ctx.fillStyle = "#b5353c";
    ctx.fillRect(x, h * 0.57, coach * 0.97, h * 0.105);
    ctx.fillStyle = "#f3d9a4";
    ctx.fillRect(x, h * 0.655, coach * 0.97, h * 0.008);
    for (let pane = 0; pane < 5; pane++) {
      ctx.fillStyle = noise(pane + 2) > 0.2 ? "#ffd98a" : "#3b2b33";
      ctx.fillRect(x + coach * (0.08 + pane * 0.18), h * 0.59, coach * 0.11, h * 0.035);
    }
  }
  ctx.fillStyle = "#0f2831";
  for (let x = w * 0.04; x < w; x += unit * 0.3)
    ctx.fillRect(x, h * 0.675, unit * 0.045, h * 0.325);
  // Its lights, broken up on the flood water.
  for (let index = 0; index < 46; index++) {
    ctx.fillStyle = `rgb(255 200 110 / ${8 + noise(index) * 26}%)`;
    ctx.fillRect(
      noise(index + 20) * w + Math.sin(t * 2 + index) * unit * 0.012,
      h * (0.76 + noise(index + 60) * 0.23),
      unit * (0.02 + noise(index + 5) * 0.08),
      h * 0.005,
    );
  }

  ctx.strokeStyle = "rgb(200 232 240 / 32%)";
  ctx.lineWidth = Math.max(1, unit * 0.0022);
  ctx.beginPath();
  for (let index = 0; index < 170; index++) {
    const y = wrap(noise(index + 300) * h + t * h * (1.5 + noise(index)), h * 1.1) - h * 0.05;
    const x = wrap(noise(index + 100) * w * 1.2 - y * 0.15, w * 1.1);
    ctx.moveTo(x, y);
    ctx.lineTo(x - unit * 0.009, y + unit * 0.06);
  }
  ctx.stroke();
};

const ocean: Draw = (ctx, w, h, t) => {
  const unit = Math.min(w, h);
  sky(ctx, w, h, ["#04101f", "#0b2c44", "#1f5d6b"]);
  glow(ctx, w * 0.34, h * 0.26, unit * 0.6, "rgb(190 235 235 / 40%)");
  disc(ctx, w * 0.34, h * 0.26, unit * 0.1, "#e9f8f1");

  // Lighthouse and its sweeping beam.
  const lx = w * 0.82;
  const ly = h * 0.36;
  const angle = Math.sin(t * 0.5) * 0.55 + Math.PI;
  ctx.save();
  ctx.translate(lx, ly);
  ctx.rotate(angle);
  const beam = ctx.createLinearGradient(0, 0, w * 0.9, 0);
  beam.addColorStop(0, "rgb(255 240 190 / 75%)");
  beam.addColorStop(1, "transparent");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(w * 0.9, -unit * 0.13);
  ctx.lineTo(w * 0.9, unit * 0.13);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#06121c";
  ctx.beginPath();
  ctx.moveTo(lx - unit * 0.028, ly);
  ctx.lineTo(lx + unit * 0.028, ly);
  ctx.lineTo(lx + unit * 0.055, h * 0.68);
  ctx.lineTo(lx - unit * 0.055, h * 0.68);
  ctx.fill();
  ctx.fillRect(lx - unit * 0.038, ly - unit * 0.05, unit * 0.076, unit * 0.014);
  disc(ctx, lx, ly - unit * 0.015, unit * 0.024, "#fff3c4");
  ridge(ctx, w, h, "#06121c", u => h * (0.75 - 0.13 * Math.max(0, 1 - Math.abs(u - 0.84) * 5)));

  const colors = ["#134a5c", "#0e3a4d", "#0a2b3e", "#061d2e", "#04131f"];
  colors.forEach((color, index) => {
    const base = 0.64 + index * 0.075;
    const wave = (u: number) =>
      h * (base + 0.013 * (index + 1) * 0.6 * Math.sin(u * (9 - index) + t * (0.6 + index * 0.18) + index * 2));
    if (index === 2) {
      const u = 0.42 + Math.sin(t * 0.08) * 0.06;
      const s = unit * 0.055;
      ctx.save();
      ctx.translate(u * w, wave(u) - s * 0.1);
      ctx.rotate(Math.sin(t * 0.9) * 0.09);
      ctx.fillStyle = "#02090f";
      ctx.beginPath();
      ctx.moveTo(-s * 1.3, -s * 0.3);
      ctx.lineTo(s * 1.3, -s * 0.3);
      ctx.lineTo(s * 0.85, s * 0.4);
      ctx.lineTo(-s * 0.9, s * 0.4);
      ctx.fill();
      ctx.fillRect(-s * 0.05, -s * 1.5, s * 0.1, s * 1.3);
      ctx.restore();
      glow(ctx, u * w, wave(u) - s * 1.6, s * 2.2, "rgb(255 170 70 / 85%)");
    }
    ridge(ctx, w, h, color, wave);
  });
};

const forest: Draw = (ctx, w, h, t) => {
  const unit = Math.min(w, h);
  sky(ctx, w, h, ["#0c2030", "#17504f", "#5f9a6a", "#d8d587"]);
  glow(ctx, w * 0.5, h * 0.6, unit * 0.8, "rgb(255 240 170 / 55%)");
  ["#3f7f63", "#235a4c", "#123b37"].forEach((color, layer) => {
    ctx.fillStyle = color;
    const count = 13 - layer * 3;
    for (let index = 0; index < count; index++) {
      const x = ((index + noise(index + layer * 30)) / count) * w;
      // Leave a clearing down the middle, wider in front.
      if (Math.abs(x / w - 0.5) < 0.08 + layer * 0.09)
        continue;
      const width = unit * (0.022 + layer * 0.02);
      ctx.fillRect(x, 0, width, h);
      for (let tier = 0; tier < 4; tier++) {
        const y = h * (tier * 0.14 - 0.02 + noise(index + tier * 7) * 0.05);
        const spread = unit * (0.09 + layer * 0.05 + tier * 0.012);
        ctx.beginPath();
        ctx.moveTo(x + width / 2, y - spread * 0.7);
        ctx.lineTo(x + width / 2 + spread, y + spread * 0.75);
        ctx.lineTo(x + width / 2 - spread, y + spread * 0.75);
        ctx.fill();
      }
    }
    ridge(ctx, w, h, color, u => h * (0.8 + layer * 0.06 + 0.015 * Math.sin(u * 8 + layer * 2)));
  });

  for (let index = 0; index < 22; index++) {
    const x = w * (0.08 + noise(index + 11) * 0.84) + Math.sin(t * 0.4 + index) * unit * 0.03;
    const y = wrap(h * noise(index + 90) - t * h * 0.012, h * 0.85) + h * 0.05;
    const s = unit * (0.012 + noise(index) * 0.022);
    glow(ctx, x, y, s * 4.5, "rgb(255 176 66 / 60%)");
    ctx.fillStyle = "#ffdf9a";
    ctx.beginPath();
    ctx.roundRect(x - s * 0.6, y - s * 0.8, s * 1.2, s * 1.6, s * 0.4);
    ctx.fill();
  }

  // The three cousins.
  ctx.fillStyle = "#061a1a";
  [0.45, 0.5, 0.56].forEach((u, index) => {
    const s = unit * [0.085, 0.062, 0.075][index]!;
    const y = h * 0.9;
    disc(ctx, u * w, y - s * 1.25, s * 0.24, "#061a1a");
    ctx.beginPath();
    ctx.roundRect(u * w - s * 0.26, y - s, s * 0.52, s * 1.2, s * 0.2);
    ctx.fill();
  });
};

const highway: Draw = (ctx, w, h, t) => {
  const unit = Math.min(w, h);
  const horizon = h * 0.52;
  sky(ctx, w, horizon * 1.02, ["#14110f", "#5a1f1f", "#e0425a", "#ff9a4d"]);
  glow(ctx, w * 0.5, horizon, unit * 0.65, "rgb(255 210 120 / 70%)");
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, horizon);
  ctx.clip();
  disc(ctx, w * 0.5, horizon - unit * 0.03, unit * 0.18, "#ffe3a0");
  ctx.fillStyle = "#2a1414";
  ctx.beginPath();
  ctx.moveTo(0, horizon);
  for (let step = 0; step <= 16; step++)
    ctx.lineTo((step / 16) * w, horizon - h * (0.02 + noise(step + 4) * 0.12 * Math.abs(step - 8) / 8));
  ctx.lineTo(w, horizon);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = "#1a0f0f";
  ctx.fillRect(0, horizon, w, h - horizon);
  const road = (y: number) => ((y - horizon) / (h - horizon)) * w * 0.55 + w * 0.006;
  ctx.fillStyle = "#0d0b0b";
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - road(horizon), horizon);
  ctx.lineTo(w * 0.5 + road(horizon), horizon);
  ctx.lineTo(w * 0.5 + road(h), h);
  ctx.lineTo(w * 0.5 - road(h), h);
  ctx.fill();

  // Lane marks and roadside posts share one perspective: depth z maps to 1 / z.
  for (let index = 12; index >= 0; index--) {
    const z = index + 1 - wrap(t * 2.2, 1);
    if (z < 0.35)
      continue;
    const near = horizon + (h - horizon) / z * 0.7;
    const far = horizon + (h - horizon) / (z + 0.4) * 0.7;
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - road(near) * 0.022, near);
    ctx.lineTo(w * 0.5 + road(near) * 0.022, near);
    ctx.lineTo(w * 0.5 + road(far) * 0.022, far);
    ctx.lineTo(w * 0.5 - road(far) * 0.022, far);
    ctx.fill();
    for (const side of [-1, 1]) {
      const x = w * 0.5 + side * road(near) * 1.12;
      ctx.fillStyle = "#ff5b6e";
      ctx.fillRect(x - unit * 0.006 / z, near - unit * 0.12 / z, unit * 0.012 / z, unit * 0.12 / z);
    }
  }

  const s = unit * 0.13;
  const cx = w * 0.5 + w * 0.09 + Math.sin(t * 0.6) * w * 0.012;
  const cy = h * 0.82;
  glow(ctx, cx, cy, s * 1.9, "rgb(255 50 70 / 40%)");
  ctx.fillStyle = "#050404";
  ctx.beginPath();
  ctx.roundRect(cx - s, cy - s * 0.42, s * 2, s * 0.72, s * 0.14);
  ctx.roundRect(cx - s * 0.7, cy - s * 0.88, s * 1.4, s * 0.6, s * 0.2);
  ctx.fill();
  ctx.fillStyle = "#ff3b4e";
  ctx.fillRect(cx - s * 0.9, cy - s * 0.22, s * 0.44, s * 0.13);
  ctx.fillRect(cx + s * 0.46, cy - s * 0.22, s * 0.44, s * 0.13);
};

const SCENES: Record<FilmScene, Draw> = { dunes, orbit, monsoon, ocean, forest, highway };

/** Draws one frame, `t` seconds in. */
export function drawFilm(ctx: Ctx, scene: FilmScene, w: number, h: number, t: number) {
  SCENES[scene](ctx, w, h, t);
}
