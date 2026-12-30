import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, film, shadow, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What there is on the shell and on the land around. The game stamps the small things on the grass when it starts.

const SIZE = { width: 124, height: 80 };
const [X, Y] = [62, 40];
const { grass: GRASS, shell: SHELL, soil: SOIL, wetSoil: WET, straw: STRAW, linen: LINEN, meadow: MEADOW } = RAMPS;
const { locustWing: PINK, heart: HEART } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** Three rows of earth with a frame of shade. */
function plot(ramp: readonly (typeof SOIL)[number][] | readonly (typeof WET)[number][]): Pose {
  const body = blank()
    .rect(X - 11, Y - 8, 23, 19, GRASS[0])
    .rect(X - 9, Y - 10, 19, 20, ramp[1])
    .rect(X - 10, Y - 9, 21, 18, ramp[1]);
  for (let row = 0; row < 4; row++) {
    const y = Y - 8 + row * 4 + (row > 1 ? 1 : 0);
    body
      .rect(X - 9, y, 19, 1, ramp[3])
      .rect(X - 9, y + 1, 19, 1, ramp[2])
      .rect(X - 9, y + 3, 19, 1, ramp[0]);
    // Lumps, none over the one of the row before.
    for (const dx of [1, 8, 13]) body.dot(X - 9 + ((dx + row * 5) % 19), y + 1, ramp[3]);
  }
  return { body };
}

/** A crack across the grass, longer and longer. */
function crack(long: number): Pose {
  const ground = blank();
  for (const [dx, dy, tilt] of [
    [0, 0, 1],
    [3, -4, -1],
    [-4, 4, -1],
  ])
    for (let i = -long; i <= long; i++) {
      const y = Y + dy + Math.round(Math.sin(i * 1.1) * 1.2) + (tilt * i) / 5;
      ground.dot(X + dx + i, y, SOIL[0]);
      if (i % 3) ground.dot(X + dx + i, y + 1, SOIL[1]);
    }
  return { ground };
}
/** The earth swells in lumps, that carry on top some of the grass there was. */
function heave(up: number): Pose {
  const body = blank();
  for (const [dx, dy, size, turf] of [
    [-6, -3, 3.6, true],
    [1, -5, 4, false],
    [7, -3, 3.4, true],
    [-9, 1, 3.4, false],
    [-3, 0, 4.6, false],
    [4, 0, 4.4, true],
    [10, 2, 3, false],
    [-6, 4, 3.8, true],
    [1, 5, 4, false],
    [7, 5, 3.4, false],
  ] as const) {
    const [x, y, r] = [X + dx * (0.55 + up * 0.45), Y + dy * (0.6 + up * 0.4) - up * 3, size * (0.55 + up * 0.45)];
    body.ball(x, y, r, r * 0.8, SOIL.slice(0, 4), { edge: SOIL[0] });
    if (turf) body.ball(x - 0.5, y - r * 0.55, r * 0.8, r * 0.4, GRASS.slice(1, 4));
  }
  return { ground: crack(9).ground, body };
}
/** Clods and pieces of turf go up and then down around the plot that is left. */
function clods(t: number): Pose {
  const body = blank();
  const how = { flat: 0.6, rise: 13, fall: 6 };
  burst(body, X, Y - 1, t, { ...how, angles: around(12, 0.03), reach: 24, size: 4, ramp: SOIL.slice(1) });
  burst(body, X, Y - 3, t, { ...how, angles: around(7, 0.1), reach: 19, size: 2.8, ramp: GRASS.slice(1) });
  return { body };
}

/** What comes up at the ends of a bed that has just opened: grass, and flowers that open last. */
function hem(tall: number, open: number): Pose {
  const body = blank();
  for (const [dx, high, tone, flower] of [
    [-6, 3, 1, null],
    [-3.5, 7, 2, [STRAW[4], STRAW[2]]],
    [-1, 5, 3, null],
    [1, 10, 1, [LINEN[4], LINEN[2]]],
    [3, 4, 3, null],
    [5.5, 6, 2, [PINK[2], PINK[1]]],
  ] as const) {
    const [x, y] = [X + dx * 1.2, Y - high * tall];
    body.tube(
      [
        [X + dx * 0.6, Y],
        [x, y],
      ],
      [0.9, 0.5],
      [GRASS[tone]],
    );
    if (!flower || open === 0) continue;
    body.dot(x, y - 1, SOIL[4]);
    if (open === 1) continue;
    const [petal, shade] = flower;
    body
      .dot(x - 1, y - 1, petal)
      .dot(x, y - 2, petal)
      .dot(x + 1, y - 1, shade)
      .dot(x, y, shade);
  }
  return { body };
}

const tuft = (dark: boolean, lean: number): Pose => {
  const body = blank();
  for (const [dx, tall] of [
    [-2, 2],
    [0, 4],
    [2, 3],
  ])
    body.tube(
      [
        [X + dx, Y],
        [X + dx * 1.3 + lean, Y - tall],
      ],
      [0.55, 0.5],
      [GRASS[dark ? 1 : 4]],
    );
  return { body };
};

const flowers = (petal: readonly [(typeof LINEN)[number], (typeof LINEN)[number]] | readonly string[]): Pose => {
  const body = blank();
  const [shade, light] = petal as [(typeof LINEN)[number], (typeof LINEN)[number]];
  for (const [dx, dy] of [
    [-5, 2],
    [2, -3],
    [6, 3],
  ]) {
    const [x, y] = [X + dx, Y + dy];
    body.rect(x, y + 2, 1, 2, GRASS[1]);
    body
      .dot(x - 1, y, light)
      .dot(x, y - 1, light)
      .dot(x + 1, y, shade)
      .dot(x, y + 1, shade)
      .dot(x, y, SOIL[4]);
  }
  return { body };
};

const stone = (size: number): Pose => ({
  body: blank()
    .ball(X, Y + 1.4, size + 0.8, size * 0.7, [GRASS[0]])
    .ball(X, Y, size, size * 0.76, SHELL.slice(1, 5), { edge: GRASS[0] }),
});

/** Of the heart, along the ground: they go under whatever walks over them. */
function roots(): Pose {
  const body = blank();
  for (const [angle, long] of [
    [0.08, 52],
    [0.43, 50],
    [0.59, 44],
    [0.89, 50],
    [0.25, 34],
  ]) {
    const [dx, dy] = [Math.cos(angle * Math.PI * 2), Math.sin(angle * Math.PI * 2) * 0.62];
    body.tube(
      [
        [X + dx * 8, Y + dy * 6],
        [X + dx * long * 0.5 + 5 * dy, Y + dy * long * 0.5],
        [X + dx * long * 0.8 - 6 * dy, Y + dy * long * 0.8 + 3],
        [X + dx * long, Y + dy * long],
      ],
      [3.4, 1.1],
      [HEART[0], RAMPS.root[1], RAMPS.root[2]],
      { edge: SOIL[1] },
    );
  }
  return { body };
}

/** From above, and in the dull colours of what is far. */
function tree(size: number, from: number): Pose {
  const body = blank().ball(X + 3, Y + 4, size, size * 0.9, [MEADOW[0]]);
  for (let i = 0; i < 5; i++) {
    const angle = from + i * 1.26;
    body.ball(X + Math.cos(angle) * size * 0.5, Y + Math.sin(angle) * size * 0.42, size * 0.62, size * 0.56, MEADOW, {
      edge: MEADOW[0],
    });
  }
  return { body: body.ball(X - 1, Y - 1, size * 0.5, size * 0.44, MEADOW.slice(1)) };
}
const boulder = (size: number): Pose => ({
  body: blank()
    .ball(X + 2, Y + 3, size, size * 0.7, [MEADOW[0]])
    .ball(X, Y, size, size * 0.74, SHELL.slice(0, 3), { edge: MEADOW[0] })
    .ball(X + size * 0.7, Y + size * 0.4, size * 0.5, size * 0.4, SHELL.slice(0, 3), { edge: MEADOW[0] }),
});

const LIT = { x: X + 4, y: Y - 18 };
/** A crooked branch with a lamp. */
function lantern(flame: number | null): Pose {
  const body = blank();
  body.tube(
    [
      [X, Y],
      [X - 1, Y - 12],
      [X, Y - 22],
    ],
    [1.9, 1.2],
    RAMPS.root,
  );
  body.tube(
    [
      [X, Y - 21],
      [X + 2, Y - 25],
      [X + 5, Y - 23],
    ],
    [1.1, 0.8],
    RAMPS.root,
  );
  const glass = flame === null ? [LINEN[2], LINEN[3]] : [STRAW[2], STRAW[3]];
  body.rect(LIT.x - 2, LIT.y - 3, 6, 7, glass[0]).rect(LIT.x - 1, LIT.y - 2, 3, 4, glass[1]);
  body.rect(LIT.x - 3, LIT.y - 4, 8, 1, INK).rect(LIT.x - 2, LIT.y + 4, 6, 1, INK);
  const glow = blank();
  if (flame !== null)
    glow
      .rect(LIT.x - 2, LIT.y - 3, 6, 7, STRAW[3])
      .rect(LIT.x - 1, LIT.y - 2 - (flame === 1 ? 1 : 0), 4, 5, STRAW[4])
      .rect(LIT.x + (flame === 2 ? 1 : 0), LIT.y - 1, 2, 3, LINEN[4]);
  return { ground: shadow(blank(), X, Y, 5), body, glow };
}

const one = { ticks: 1, outline: false } as const;
export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    dry: film([plot(SOIL)], one),
    wet: film([plot(WET)], one),
    opens: film([crack(4), crack(9), heave(0.2), heave(1), ...[0.24, 0.46, 0.7, 0.93].map(clods)], {
      ticks: [2, 2, 2, 2, 2, 2, 3, 3],
      impact: 4,
    }),
    hem: film([hem(0.3, 0), hem(0.8, 0), hem(1.25, 0), hem(0.9, 1), hem(1, 2)], {
      ticks: [2, 2, 2, 3, 1],
      outline: false,
    }),
    tuft: film([tuft(true, 0), tuft(false, 0.6), tuft(true, -0.8)], one),
    flowers: film([flowers([STRAW[2], STRAW[4]]), flowers([LINEN[2], LINEN[4]]), flowers([PINK[1], PINK[2]])], one),
    stone: film([stone(3.2), stone(2.2)], one),
    roots: film([roots()], one),
    tree: film([tree(9, 0), tree(7, 0.6), tree(11, 0.3)], one),
    boulder: film([boulder(5), boulder(3.6)], one),
    lantern: film([lantern(null)], { ticks: 1, loop: true }),
    lit: film([lantern(0), lantern(1), lantern(0), lantern(2)], { ticks: [9, 5, 7, 6], loop: true }),
  },
} satisfies EntityDrawing;
