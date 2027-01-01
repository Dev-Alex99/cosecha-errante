import { INK, RAMPS, SIGNS, type Ramp } from '../palette.ts';
import { Sketch } from '../sketch.ts';

// What flies around the beast when it gets up: the birds that lived on it, and earth.

const { linen: LINEN, locust: BLUE, straw: STRAW, soil: SOIL } = RAMPS;

export const BIRD = { width: 30, height: 36 };
export const PERCH = { x: 14, y: 28 };
/** `wing`: from -1, down, to 1, up. Null: folded, on the ground. */
export function bird(wing: number | null, nod = 0): Sketch {
  const on = new Sketch(BIRD.width, BIRD.height);
  const { x, y } = PERCH,
    up = wing === null ? 0 : 4;
  if (wing === null) on.rect(x, y - 1, 1, 2, INK).rect(x + 2, y - 1, 1, 2, INK);
  on.tube(
    [
      [x - 3, y - 4 - up],
      [x - 10, y - 3 - up],
    ],
    [2, 1],
    BLUE.slice(0, 2),
  );
  on.ball(x + 0.5, y - 4.5 - up, 5, 3.8, BLUE.slice(1, 4)).ball(x + 1.6, y - 3.4 - up, 3.4, 2.4, LINEN.slice(3));
  on.ball(x + 5, y - 8 - up + nod, 3.1, 2.9, BLUE.slice(1, 4)).dot(x + 6, y - 9 - up + nod, INK);
  on.rect(x + 8, y - 8 - up + nod, 2, 1, STRAW[2]);
  if (wing !== null)
    on.tube(
      [
        [x + 1, y - 7 - up],
        [x - 2, y - 7 - up - wing * 6],
        [x - 6, y - 6 - up - wing * 11],
      ],
      [2.8, 2.4, 0.7],
      BLUE.slice(1),
      { edge: INK },
    );
  else
    on.tube(
      [
        [x + 2, y - 5],
        [x - 5, y - 4],
      ],
      [2, 0.8],
      BLUE.slice(0, 3),
    );
  return on;
}

export const PUFF = { width: 72, height: 60 };
export const FROM = { x: 36, y: 48 };
/** A cloud of earth that opens and falls apart. `t`: from 0 to 1. */
export function dust(t: number, ramp: Ramp = SOIL): Sketch {
  const on = new Sketch(PUFF.width, PUFF.height);
  const out = 1 - (1 - t) ** 2;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.4,
      far = (8 + (i % 3) * 5) * out + 4;
    const r = (9 + ((i * 5) % 4)) * (t < 0.3 ? 0.6 + t * 1.6 : 1.1 - (t - 0.3) * 1.45);
    if (r < 1) continue;
    on.ball(
      FROM.x + Math.cos(a) * far * 1.4,
      FROM.y - 10 - out * 13 + Math.sin(a) * far * 0.7,
      r,
      r * 0.86,
      ramp.slice(2),
      { bias: 0.1 },
    );
  }
  return on;
}

export const CLOD = { width: 20, height: 18 };
/** Earth with its grass, three sizes. */
export function clod(size: number): Sketch {
  const on = new Sketch(CLOD.width, CLOD.height);
  on.ball(10, 9, size, size * 0.86, SOIL.slice(0, 4), { bias: -0.05 }).ball(
    10 - size * 0.3,
    9 + size * 0.3,
    size * 0.6,
    size * 0.5,
    SOIL.slice(0, 3),
  );
  if (size > 3)
    on.tube(
      [
        [10 - size * 0.8, 9 - size * 0.6],
        [10, 9 - size],
        [10 + size * 0.8, 9 - size * 0.5],
      ],
      [1.3, 1.6, 1.2],
      RAMPS.grass.slice(1, 4),
    );
  return on;
}

export const BANK = { width: 512, height: 90 };
/** Clouds over the horizon, in two tones, which take their colour from each sky. */
export function clouds(): Sketch {
  const on = new Sketch(BANK.width, BANK.height);
  const { linen } = RAMPS;
  for (let i = 0; i < 46; i++) {
    const x = (i * 0.618034 * BANK.width) % BANK.width,
      heap = Math.sin((x / BANK.width) * Math.PI * 4) * 0.5 + 0.5,
      r = 10 + heap * 20 * (((i * 7) % 5) / 4);
    for (const at of [x, x - BANK.width, x + BANK.width])
      on.ball(at, BANK.height - 6 - heap * 26 * (((i * 3) % 7) / 6), r * 1.5, r * 0.8, linen.slice(3), { bias: 0.05 });
  }
  on.rect(0, BANK.height - 14, BANK.width, 14, linen[3]);
  return on;
}

/** One that goes by alone. */
export function cloud(seed: number): Sketch {
  const on = new Sketch(BANK.width, BANK.height);
  const long = 46 + seed * 26;
  for (let i = 0; i < 11; i++) {
    const at = (i / 10) * 2 - 1,
      r = (1 - at * at) * 12 + 5 + ((i * (5 + seed)) % 4) * 1.6;
    on.ball(BANK.width / 2 + at * long, BANK.height - 14 - r * 0.7, r * 1.35, r * 0.8, RAMPS.linen.slice(3), {
      bias: 0.08,
    });
  }
  // Flat underneath.
  return on.repaint((color, _x, y) => (y > BANK.height - 13 ? null : color));
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** Whether that point of the pattern in which the game melts one color into another is lit. `much`: from 0 to 1. */
const isLit = (x: number, y: number, much: number): boolean => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < much;

export const WEAVE = { width: 512, height: 48 };
/** One color that melts into the one over it. White, to take that of each sky. */
export function weave(high: number): Sketch {
  const on = new Sketch(WEAVE.width, WEAVE.height);
  for (let y = 0; y < high; y++)
    for (let x = 0; x < WEAVE.width; x++)
      if (isLit(x, y, (y + 0.5) / high)) on.dot(x, WEAVE.height - high + y, SIGNS.spark);
  return on;
}

export const SUN = { width: 208, height: 208 };
/** Through the mist of the morning, with its light around it. */
export const sun = (): Sketch => {
  const { linen, straw } = RAMPS,
    on = new Sketch(SUN.width, SUN.height),
    half = SUN.width / 2;
  for (let y = 0; y < SUN.height; y++)
    for (let x = 0; x < SUN.width; x++) {
      const far = Math.hypot(x + 0.5 - half, y + 0.5 - half);
      if (far < 39) on.dot(x, y, linen[4]);
      else if (far < 56) on.dot(x, y, isLit(x, y, 1 - (far - 39) / 17) ? linen[4] : straw[4]);
      else if (far < half && isLit(x, y, 0.72 * (1 - (far - 56) / (half - 56)) ** 1.3)) on.dot(x, y, linen[4]);
    }
  return on;
};
