import { RAMPS, type Color, type Ramp } from './palette.ts';
import { cycle, shadow, wave, type Pose } from './parts.ts';
import { X, Y, blank, grain, swayed } from './scenery.ts';
import type { Sketch } from './sketch.ts';

// The trees of the wood in spring.

const { root: BARK, spring: SPRING } = RAMPS;
export const DARK = RAMPS.woods[0];

type Ball = readonly [x: number, y: number, r: number];
/** Balls of leaves, the ones behind first. */
export function crown(balls: readonly Ball[], ramp: Ramp, edge: Color, salt: number): Sketch {
  const on = blank();
  const low = Math.max(...balls.map(([, y, r]) => y + r)),
    high = Math.min(...balls.map(([, y, r]) => y - r));
  for (const [b, [x, y, r]] of [...balls].toSorted((p, q) => p[1] - p[2] * 0.3 - (q[1] - q[2] * 0.3)).entries()) {
    const own = 0.34 - ((y - high) / (low - high)) * 0.72;
    on.ball(X + x, Y + y, r, r * 0.86, ramp, { edge: ramp[1], bias: own });
    // Bunches of leaves on each of its volumes: they break its border and take the light one by one.
    const many = Math.round(r * 1.5);
    for (let i = 0; i < many; i++) {
      const a = i * 2.399963 + b * 1.7 + salt,
        far = Math.sqrt((i + 0.5) / many) * 1.04;
      const [u, v] = [Math.cos(a) * far, Math.sin(a) * far];
      const light = -u * 0.42 - v * 0.62 + own * 0.9 + 0.12 + (((i * 7 + b * 5) % 5) - 2) * 0.09;
      const size = 1.9 + ((i * 5 + b) % 3) * 0.5;
      const step = Math.max(0, Math.min(ramp.length - 1, Math.floor(((light + 0.62) / 1.35) * ramp.length)));
      const [cx, cy] = [X + x + u * r, Y + y + v * r * 0.86];
      on.ball(cx + 0.8, cy + 1, size, size * 0.7, [ramp[Math.max(0, step - 1)]]);
      on.ball(cx, cy, size, size * 0.66, [ramp[step]]);
    }
  }
  return on.contour(edge);
}
export const CHERRY: readonly Ball[] = [
  [-24, -44, 14],
  [24, -46, 15],
  [0, -40, 15],
  [-13, -58, 16],
  [15, -62, 16],
  [-30, -54, 10],
  [33, -56, 10],
  [0, -72, 14],
  [-6, -52, 13],
  [12, -48, 12],
];
export const OAK: readonly Ball[] = [
  [-30, -46, 15],
  [30, -44, 16],
  [0, -40, 17],
  [-18, -64, 17],
  [18, -66, 18],
  [0, -82, 16],
  [-34, -60, 10],
  [36, -60, 11],
  [-7, -56, 16],
  [14, -50, 14],
];
export const YOUNG: readonly Ball[] = [
  [-10, -30, 11],
  [11, -31, 11],
  [0, -44, 12],
  [0, -32, 11],
];

export function trunk(tall: number, wide: number): Pose {
  const body = blank();
  body.tube(
    [
      [X - 1, Y - 6],
      [X - wide * 2.1, Y + 1],
    ],
    [wide * 0.6, 1],
    BARK,
    { edge: DARK },
  );
  body.tube(
    [
      [X + 1, Y - 6],
      [X + wide * 2.2, Y + 2],
    ],
    [wide * 0.6, 1],
    BARK,
    { edge: DARK },
  );
  body.tube(
    [
      [X, Y - tall * 0.55],
      [X - wide * 2, Y - tall * 0.85],
      [X - wide * 4, Y - tall],
    ],
    [wide * 0.55, 1],
    BARK,
    { edge: DARK },
  );
  body.tube(
    [
      [X, Y - tall * 0.6],
      [X + wide * 2, Y - tall * 0.8],
      [X + wide * 4, Y - tall * 1.02],
    ],
    [wide * 0.55, 1],
    BARK,
    { edge: DARK },
  );
  body.tube(
    [
      [X, Y],
      [X + 2, Y - tall * 0.5],
      [X, Y - tall],
    ],
    [wide, wide * 0.7],
    BARK,
    { edge: DARK },
  );
  body.ball(X - wide * 0.4, Y - 4, wide * 0.8, 3, SPRING.slice(1));
  return { ground: shadow(blank(), X + 5, Y + 2, tall * 0.62), body: grain(body, BARK, 3, 0.22) };
}

/** A crown that breathes with the wind. */
export const windy = (sketch: Sketch, by: number, tall: number): Pose[] =>
  cycle(4, (turn) => ({ body: swayed(sketch, wave(turn) * by, Y - 20, tall) }));
