import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, film, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What is left in the air, for a moment, of what somebody does or gets. From the point of the ground where it happens.

const SIZE = { width: 100, height: 92 };
const [X, Y] = [50, 54];
const { soil: SOIL, wing: WATER, chili: RED, linen: DUST, leaf: LEAF, corn: GRAIN } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

const crumbs = (t: number): Pose => ({
  body: burst(blank(), X, Y - 3, t, {
    angles: around(9, 0.06),
    reach: 13,
    flat: 0.5,
    rise: 9,
    size: 2.8,
    ramp: SOIL.slice(1),
  }),
});

/** Drops that come down on the soil, and what each one lifts when it lands. */
function drops(t: number): Pose {
  const body = blank(),
    ground = blank();
  for (const [i, [dx, dy, late]] of [
    [-7, 1, 0],
    [4, -2, 0.12],
    [-1, 3, 0.24],
    [8, 2, 0.3],
    [-4, -3, 0.4],
    [2, 0, 0.5],
    [-9, -2, 0.18],
    [9, -3, 0.06],
    [0, -4, 0.34],
    [6, 4, 0.44],
  ].entries()) {
    const age = (t - late) / 0.5;
    if (age < 0 || age >= 1) continue;
    const [x, y] = [X + dx, Y - 4 + dy];
    if (age < 0.5)
      body.tube(
        [
          [x, y - 18 * (1 - age * 2)],
          [x, y - 3 - 18 * (1 - age * 2)],
        ],
        [1.9, 0.7],
        WATER,
      );
    else {
      const wide = 2 + (age - 0.5) * 8;
      ground.ball(x, y, wide, wide * 0.5, [WATER[1]]).ball(x, y, wide - 1, wide * 0.5 - 0.8, [RAMPS.wetSoil[2]]);
      for (const side of [-1, 1]) body.dot(x + side * wide, y - 5 + Math.abs(age - 0.7) * 8, WATER[i % 2 ? 2 : 1]);
    }
  }
  return { ground, body };
}

/** On a farmer: the flash, two cuts and red drops. */
const HURT: Pose[] = [
  { glow: star(star(blank(), X, Y - 13, 15, SIGNS.flash, 4), X, Y - 13, 8, SIGNS.spark, 2) },
  ...[0.3, 0.6, 0.92].map((t) => ({
    glow: burst(blank(), X, Y - 13, t, {
      angles: around(8, 0.05),
      reach: 17,
      rise: 3,
      fall: 12,
      size: 2.8,
      ramp: RED.slice(1),
    }),
  })),
];

/** A body falls: the dust goes out along the ground. */
const dust = (t: number, size: number): Pose => ({
  body: burst(blank(), X, Y - 1, t, {
    angles: around(12, 0.04),
    reach: 27,
    flat: 0.42,
    rise: 4,
    size,
    ramp: DUST.slice(1, 4),
  }),
});

/** A foot of the beast lands in a hurry: clouds that open around it, and get thinner. */
const cloud = (t: number): Pose => ({
  body: around(12, 0.05).reduce((body, turn, i) => {
    const angle = turn * Math.PI * 2,
      out = 25 + 13 * (1 - (1 - t) ** 2) + (i % 3) * 2,
      size = [7, 5, 6][i % 3] * (1 - t * 0.75);
    const x = X + Math.cos(angle) * out,
      y = Y - 6 + Math.sin(angle) * out * 0.85 - t * 5;
    return body.ball(x, y, size, size * 0.7, SOIL.slice(3));
  }, blank()),
});

/** Life goes back up: leaves and sparks climbing around whoever gets up, faster and faster. */
function rise(t: number): Pose {
  const body = blank(),
    glow = blank(),
    ground = blank();
  for (const [i, turn] of around(6).entries()) {
    const up = t * 30 - (i % 3) * 5;
    if (up < 0 || up > 26) continue;
    const angle = (turn + t * 0.8) * Math.PI * 2;
    const [x, y] = [X + Math.cos(angle) * 11, Y - 2 - up + Math.sin(angle) * 4];
    if (i % 2) body.ball(x, y, 2.6, 1.5, LEAF.slice(1), { turn: turn + t });
    else star(glow, x, y, t < 0.8 ? 2 : 1, i % 4 ? SIGNS.flash : SIGNS.spark);
  }
  const wide = 6 + t * 14;
  if (t < 0.7) ground.ball(X, Y, wide, wide * 0.42, [LEAF[3]]).ball(X, Y, wide - 1.6, wide * 0.42 - 1.4, [LEAF[2]]);
  if (t < 0.7)
    ground.repaint((color, px, py) =>
      Math.hypot((px + 0.5 - X) / (wide - 1.6), (py + 0.5 - Y) / (wide * 0.42 - 1.4)) < 1 ? null : color,
    );
  return { ground, body, glow };
}

/** Something goes into the store: sparks on their way up. */
const gleam = (t: number): Pose => ({
  glow: [-6, 0, 6].reduce(
    (glow, dx, i) =>
      star(
        glow,
        X + dx * (1 + t * 0.4),
        Y - 7 - t * (12 + (i % 2) * 6),
        Math.round(3 * (1 - t)),
        i % 2 ? SIGNS.spark : GRAIN[4],
      ),
    blank(),
  ),
});

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    plant: film([0.12, 0.35, 0.6, 0.88].map(crumbs), { ticks: [2, 2, 3, 3] }),
    water: film([0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map(drops), { ticks: 2, outline: false }),
    hurt: film(HURT, { ticks: [1.5, 2, 3, 3], outline: false }),
    down: film([dust(0.2, 5), dust(0.45, 5), dust(0.7, 4.6), dust(0.93, 4)], { ticks: [2, 3, 3, 4] }),
    stomp: film([0.05, 0.3, 0.6, 0.9].map(cloud), { ticks: [2, 3, 4, 5], outline: false }),
    revive: film([0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map(rise), { ticks: [2, 2, 2, 2, 3, 3, 3], outline: false }),
    pickup: film([0, 0.3, 0.6, 0.9].map(gleam), { ticks: [2, 2, 3, 3], outline: false }),
  },
} satisfies EntityDrawing;
