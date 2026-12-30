import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, film, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What an awakened plant leaves when it dies, on its way to the heart, and what it does to whoever takes an upgrade.

const SIZE = { width: 72, height: 72 };
const [X, Y] = [36, 52];
const SAP = RAMPS.leaf.slice(2);
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** A thick drop, held by its middle. It crosses grass: what tells it apart is the light that it has inside. */
const DROP: Pose = {
  body: blank()
    .poly(
      [
        [X, Y - 7],
        [X + 3.2, Y],
        [X - 3.2, Y],
      ],
      SAP[2],
    )
    .ball(X, Y + 1, 4.2, 4.2, SAP.slice(1))
    .ball(X - 0.5, Y + 1, 2, 2, [SIGNS.flash])
    .dot(X - 2, Y - 1, SIGNS.spark),
};

/** It climbs around them from the ground and closes over the hat, where it bursts. */
function climb(t: number): Pose {
  const body = blank(),
    glow = blank(),
    ground = blank();
  const wide = 15 * (1 - t * 0.5);
  if (t < 0.7) {
    ground.ball(X, Y, wide, wide * 0.42, [SAP[1]]);
    ground.repaint((color, x, y) =>
      Math.hypot((x + 0.5 - X) / (wide - 2), (y + 0.5 - Y) / (wide * 0.42 - 1.4)) < 1 ? null : color,
    );
  }
  for (const [i, turn] of around(3).entries())
    for (let tail = 0; tail < 5; tail++) {
      const at = t - tail * 0.045;
      if (at < 0) continue;
      const angle = (turn + at * 0.9) * Math.PI * 2,
        r = 14 * (1 - at * 0.6);
      const [x, y] = [X + Math.cos(angle) * r, Y - at * 32 + Math.sin(angle) * r * 0.36];
      const size = 2.8 - tail * 0.45;
      body.ball(x, y, size, size, SAP);
      if (tail === 0) star(glow, x, y, i === 0 ? 2 : 1, SIGNS.spark);
    }
  return { ground, body, glow };
}
const open = (t: number): Pose => ({
  body: burst(blank(), X, Y - 30, t, { angles: around(9, 0.05), reach: 19, flat: 0.8, fall: 9, size: 3, ramp: SAP }),
  ...(t < 0.3 && { glow: star(blank(), X, Y - 30, 11, SIGNS.flash, 3) }),
});

export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    drop: film([DROP], { ticks: 1 }),
    taken: film([...[0.1, 0.35, 0.6, 0.85].map(climb), ...[0.15, 0.5, 0.85].map(open)], {
      ticks: [2, 2, 2, 2, 2, 3, 3],
    }),
  },
} satisfies EntityDrawing;
