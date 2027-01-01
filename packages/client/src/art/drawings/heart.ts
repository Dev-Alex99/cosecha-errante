import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Ramp } from '../palette.ts';
import { around, burst, film, shadow, star, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The heart of the beast, on its back: half an organ, half a seed that took root there.

const SIZE = { width: 76, height: 76 };
const [X, Y] = [38, 60];
const { heart: FLESH, leaf: LEAF, root: ROOT, linen: LINEN } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Beating {
  /** Pixels that it swells. */
  swell: number;
  /** How its leaves hang, from 0 to 1. */
  droop?: number;
  ramp?: Ramp;
}

function heart({ swell, droop = 0, ramp = FLESH }: Beating): Pose {
  const body = blank();
  const top = Y - 26 - swell * 0.4;
  const leaves = droop > 0 ? RAMPS.stem : LEAF.slice(1);
  // What comes out of it, behind: two arteries that ended up as stalks.
  for (const [side, long] of [
    [-1, 9],
    [1, 13],
  ]) {
    const tip = { x: X + side * (long + 1), y: top - 8 - long * 0.5 + droop * 5 };
    body.tube(
      [
        [X + side * 2, top],
        [X + side * 3, top - 13],
        [tip.x, tip.y],
      ],
      [3.4, 1.8],
      ramp.slice(0, 4),
      { edge: INK },
    );
    body.ball(tip.x + side * 3, tip.y - 1 + droop * 3, 4.4, 2.3, leaves, {
      edge: INK,
      turn: side * (droop * 0.22 - 0.08),
    });
  }
  // Two lobes with a deep cleft, down to a point.
  const flesh = blank();
  const [half, wide] = [7.6 + swell * 0.3, 8.8 + swell * 0.6];
  for (const side of [-1, 1]) {
    flesh.ball(X + side * half, top, wide, 8.6 + swell * 0.6, [ramp[2]]);
    flesh.poly(
      [
        [X, top + 1],
        [X + side * (half + wide * 0.98), top + 2],
        [X + side * (half + wide * 0.8), top + 7],
        [X + side * 7, Y - 8],
        [X, Y - 1],
      ],
      ramp[2],
    );
  }
  // One volume for the whole of it, with its light on the left.
  flesh.repaint((_, px, py) => {
    const far = Math.min(Math.hypot(px - X + half, py - top + 2), Math.hypot(px - X - half + 1, py - top + 1) + 4);
    const light = (0.98 - far / 22 - (px - X) * 0.012 - (py - top - 6) * 0.01) * 1.3 - 0.3;
    return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(light * ramp.length)))];
  });
  flesh.tube(
    [
      [X, top - 5],
      [X - 0.5, top + 3],
    ],
    [1, 0.5],
    [ramp[0]],
  );
  for (const [from, middle, to] of [
    [-10, -8, -3],
    [10, 8, 3],
  ])
    flesh.tube(
      [
        [X + from, top + 4],
        [X + middle, top + 11],
        [X + to, Y - 6],
      ],
      [0.7, 0.5],
      [ramp[1]],
    );
  if (ramp === FLESH) flesh.ball(X - half - 2.4, top - 3.4 - swell * 0.3, 2.8, 1.8, [LINEN[4]]);
  body.add(flesh, 0, 0, { edge: INK });
  // It took root by its point.
  for (const [dx, dy, bend] of [
    [-17, 0, -5],
    [17, 1, -5],
    [-9, 4, 0],
    [10, 4, 0],
  ])
    body.tube(
      [
        [X + Math.sign(dx), Y - 5],
        [X + dx * 0.6, Y - 2 + bend],
        [X + dx, Y + dy - 1],
      ],
      [2.6, 0.9],
      ROOT,
      { edge: INK },
    );
  return { ground: shadow(blank(), X, Y, 18 + swell), body };
}

/** Darker, with its leaves dry. */
const WEAK = [FLESH[0], FLESH[0], FLESH[1], FLESH[2], FLESH[3]];
const failing = (swell: number, droop: number): Pose => heart({ swell, droop, ramp: WEAK });

/** Leaves that come out of it, turn and go up. With an edge and a pale halo, because by day they fly over grass. */
function healing(t: number): Pose {
  const glow = blank();
  // Light that opens around the heart.
  for (const angle of around(12, 0.03)) {
    const far = 15 + 16 * t,
      long = 7 * (1 - t);
    const [dx, dy] = [Math.cos(angle * Math.PI * 2), Math.sin(angle * Math.PI * 2) * 0.8];
    if (long > 1)
      glow.tube(
        [
          [X + dx * far, Y - 20 + dy * far],
          [X + dx * (far + long), Y - 20 + dy * (far + long)],
        ],
        [1.6, 0.8],
        [SIGNS.flash],
      );
  }
  for (const [i, side] of [-1, -0.62, -0.25, 0.1, 0.45, 0.78, 1].entries()) {
    const out = 1 - (1 - t) ** 2,
      size = 7.5 * (1 - t * 0.5) * [1, 0.8, 0.9][i % 3];
    const x = X + side * (10 + 18 * out),
      y = Y - 18 - out * [14, 26, 20, 30][i % 4] + Math.abs(side) * 6;
    glow.ball(x, y, size, size * 0.55, [LEAF[3], LEAF[4], SIGNS.flash], {
      edge: INK,
      turn: side * 0.12 + wave(t + i * 0.37) * 0.09,
    });
  }
  return { glow };
}

const splash = (t: number, size: number): Pose => ({
  glow: burst(blank(), X, Y - 18, t, {
    angles: around(11, 0.04),
    reach: 30,
    rise: 6,
    fall: 14,
    size,
    ramp: FLESH.slice(1),
  }),
});

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    /** Two beats and a rest. Its light swells with it: see `heartbeat`. */
    beat: film(
      [0, 0.8, 2.4, 0.9, 1.7, 0.5, 0].map((swell) => heart({ swell })),
      { ticks: [8, 2, 4, 3, 4, 3, 24], loop: true },
    ),
    /** The same beats, twice as fast: the beast hurries. */
    race: film(
      [0, 0.8, 2.4, 0.9, 1.7, 0.5, 0].map((swell) => heart({ swell })),
      { ticks: [2, 2, 4, 2, 4, 2, 8], loop: true },
    ),
    /** Small beats in a hurry, and one that is missing. */
    weak: film([failing(0, 0.9), failing(1.3, 1), failing(0, 1), failing(1, 0.9), failing(-0.6, 1)], {
      ticks: [5, 3, 4, 3, 9],
      loop: true,
    }),
    /** Over whatever it is doing. */
    hurt: film(
      [
        { glow: star(star(blank(), X, Y - 18, 24, SIGNS.flash, 6), X, Y - 18, 13, SIGNS.spark, 4) },
        splash(0.25, 5),
        splash(0.5, 4.4),
        splash(0.75, 4),
        splash(0.95, 3),
      ],
      { ticks: [1.5, 2, 2, 3, 3], outline: false, pack: 'day' },
    ),
    /** It gets some life back. */
    heal: film(
      [
        { glow: star(star(blank(), X, Y - 20, 25, SIGNS.flash, 6), X, Y - 20, 13, LEAF[4], 4) },
        healing(0.2),
        healing(0.42),
        healing(0.62),
        healing(0.8),
        healing(0.95),
      ],
      { ticks: [2, 3, 3, 4, 4, 4], outline: false },
    ),
  },
} satisfies EntityDrawing;
