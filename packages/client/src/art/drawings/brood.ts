import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Ramp } from '../palette.ts';
import { around, burst, cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { seam } from '../queen/pen.ts';
import { Sketch } from '../sketch.ts';

// A nest that the Queen lays: still soft, with light inside, and it beats faster and faster until it opens.

const SIZE = { width: 64, height: 58 };
const [X, Y] = [32, 46];
const { stone: STONE, stripe: DARK, wasp: FUR, locustWing: ROSE, maw: MAW, tick: HIDE } = RAMPS;
const PAPER = [DARK[1], FUR[0], STONE[0], FUR[1], STONE[1]];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  /** How big it is, from 0 to 1: it grows until it opens. */
  grown: number;
  /** How much of its light is seen, from 0 to 1. */
  lit?: number;
  /** Pixels that it is wider and lower. */
  flat?: number;
  bent?: number;
}

function pod({ grown, lit = 0, flat = 0, bent = 0 }: Doing): Required<Pose> {
  const body = blank(),
    glow = blank();
  const rx = 9 + grown * 6 + flat,
    ry = 9 + grown * 7 - flat * 0.8,
    y = Y - ry + 2;
  // What holds it to the ground.
  for (const [side, far] of [
    [-1, 1],
    [1, 1],
    [-1, 0.5],
    [1, 0.4],
  ])
    body.tube(
      [
        [X + side * rx * 0.6 * far, Y - 5],
        [X + side * (rx + 1) * far, Y - 3],
        [X + side * (rx + 4) * far, Y + 1 + (1 - far) * 2],
      ],
      [2.6, 1.6, 0.6],
      PAPER.slice(0, 4),
      { edge: INK },
    );
  // The mouths, still shut: it will open through them.
  for (const [dx, dy, wide] of [
    [-0.72, -0.72, 2.6],
    [0.8, -0.6, 2.9],
    [0.1, -1.05, 3.2],
  ]) {
    const at = [X + dx * rx + bent, y + dy * ry] as const;
    body.tube([[X + dx * rx * 0.5, y + dy * ry * 0.5], at], [wide + 1.8, wide], PAPER, { edge: INK, bias: -0.15 });
    body.ball(at[0], at[1], wide - 0.4, wide * 0.7, [lit > 0.3 ? ROSE[1] : MAW[0]]);
    if (lit > 0.3) glow.ball(at[0], at[1], (wide - 1) * lit, (wide - 1) * 0.7 * lit, [ROSE[2]]);
  }
  const shell = blank().ball(X + bent * 0.5, y, rx, ry, PAPER, { bias: -0.12 });
  shell.repaint((color, px, py) => {
    // Chewed in rows, like her gown.
    const row = (py - y + Math.sin((px - X) * 0.32) * 1.3 + 60) / 3.2;
    return row % 1 > 0.7 ? PAPER[Math.max(0, PAPER.indexOf(color as (typeof PAPER)[number]) - 1)] : color;
  });
  body.ball(X + bent * 0.5, y, rx, ry, [PAPER[1]], { edge: INK }).add(shell);
  // The light goes along where it will break, more of it each time.
  if (lit > 0)
    shell.pixels.forEach((color, i) => {
      if (!color) return;
      const [px, py] = [i % SIZE.width, Math.floor(i / SIZE.width)];
      const gap = seam(px - X - bent * 0.5, (py - y) * 1.1, 8, 23);
      if (gap < lit * 1.7) glow.dot(px, py, gap < lit * 0.7 ? SIGNS.flash : ROSE[gap < lit * 1.2 ? 2 : 1]);
    });
  return { ground: shadow(blank(), X, Y, rx + 3), body, glow };
}

/** What is left of it: a cup of torn paper, with somebody still coming out. */
function cup(turn: number): Pose {
  const body = blank(),
    glow = blank();
  for (const [i, dx] of [-11, -6, 0, 6, 11].entries())
    body.poly(
      [
        [X + dx - 4, Y - 7],
        [X + dx * 1.15, Y - 14 - [2, 6, 3, 7, 2][i]],
        [X + dx + 4, Y - 7],
      ],
      PAPER[1 + (i % 2)],
      { edge: INK },
    );
  body.ball(X, Y - 7, 14, 6, PAPER.slice(0, 3), { edge: INK }).ball(X, Y - 8, 12, 4.4, [MAW[0]]);
  glow.ball(X, Y - 7.6, 8 + wave(turn), 2.6, [ROSE[1]]).ball(X, Y - 7.4, 5 + wave(turn), 1.6, [ROSE[2]]);
  body.ball(X - 3 + wave(turn) * 2, Y - 10 - wave(turn + 0.25), 3.4, 2.8, HIDE.slice(0, 3));
  glow.rect(X - 4 + wave(turn) * 2, Y - 11 - wave(turn + 0.25), 1, 2, SIGNS.eye);
  glow.rect(X - 2 + wave(turn) * 2, Y - 11 - wave(turn + 0.25), 1, 2, SIGNS.eye);
  body.ball(X, Y - 2.5, 13, 4, PAPER, { bias: -0.05 });
  return { ground: shadow(blank(), X, Y, 17), body, glow };
}

const chunks = (on: Sketch, t: number, reach: number, ramp: Ramp, size = 3.6, from = 0.03): Sketch =>
  burst(on, X, Y - 14, t, { angles: around(11, from), reach, flat: 0.75, fall: 14, rise: 9, size, ramp });

/** It opens on its own: the light goes out through where it was seen. */
const opening = (t: number): Pose => {
  const { ground, body, glow } = cup(t);
  return { ground, body: chunks(body!, t, 27, PAPER), glow: chunks(glow!, t, 20, ROSE, 2.4, 0.5) };
};
/** Broken in time: only paper and what had not grown yet, that goes out. */
const breaking = (t: number): Pose => ({
  ground: t < 0.6 ? shadow(blank(), X, Y, 15 - t * 10) : undefined,
  body: chunks(blank(), t, 28, PAPER, 4.4),
  glow: chunks(blank(), t, 18, ROSE, 3, 0.52),
});

/** Of its beats until it opens: how long each one takes, in ticks, and how many there are of each. */
const BEATS = [
  [14, 5],
  [10, 6],
  [7, 7],
  [4, 15],
] as const;
const beats = BEATS.flatMap(([ticks, many], stage) =>
  Array.from({ length: many }, (_, i) => {
    const grown = (stage + i / many) / BEATS.length,
      // Few drawings: it grows in steps of a beat, and those of the same step share theirs.
      step = Math.round(grown * 9) / 9;
    const swells = Math.max(1, Math.round(ticks * 0.4));
    return [
      { pose: { grown: step, lit: 0.15 + step * 0.35, flat: 1.2 }, ticks: ticks - swells },
      { pose: { grown: step + 0.12, lit: 0.4 + step * 0.6, flat: -0.8, bent: i % 2 ? 1 : -1 }, ticks: swells },
    ];
  }).flat(),
);
const drawn = new Map<string, Required<Pose>>();
const podOf = (how: Doing): Required<Pose> => {
  const key = JSON.stringify(how),
    known = drawn.get(key) ?? pod(how);
  drawn.set(key, known);
  return known;
};

export default {
  pack: 'pass',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    laid: film(
      beats.map(({ pose }) => podOf(pose)),
      { stays: true, ticks: beats.map(({ ticks }) => ticks) },
    ),
    // It falls out of her, squashes and settles.
    birth: film(
      [
        pod({ grown: 0, flat: -3 }),
        pod({ grown: 0, flat: 4 }),
        pod({ grown: 0, flat: -1.6 }),
        pod({ grown: 0, flat: 1.2 }),
      ],
      { ticks: [2, 3, 3, 2] },
    ),
    open: film(
      cycle(4, (turn) => cup(turn)),
      { ticks: 5, loop: true },
    ),
    opens: film([{ glow: star(blank(), X, Y - 14, 24, SIGNS.flash, 9) }, ...[0.2, 0.45, 0.7, 0.92].map(opening)], {
      ticks: [2, 3, 3, 4, 4],
    }),
    burst: film([{ glow: star(blank(), X, Y - 14, 18, SIGNS.flash, 7) }, ...[0.25, 0.5, 0.75, 0.95].map(breaking)], {
      ticks: [2, 2, 3, 3, 4],
    }),
  },
} satisfies EntityDrawing;
