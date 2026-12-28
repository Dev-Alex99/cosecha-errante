import { X, Y, blank, type Frame, type Held } from './farmer.ts';
import { INK, RAMPS, SIGNS, type Color } from './palette.ts';
import { around, burst, star } from './parts.ts';
import type { Sketch } from './sketch.ts';

// What a player holds and what is seen around them.

export const sling: Held = (sketch, x, y) => {
  sketch
    .rect(x, y - 3, 1, 4, RAMPS.root[2])
    .rect(x - 1, y - 5, 1, 2, RAMPS.root[3])
    .rect(x + 1, y - 5, 1, 2, RAMPS.root[2]);
};
export const seed: Held = (sketch, x, y) => {
  sketch.ball(x + 1, y + 1.5, 1.5, 1.5, RAMPS.corn, { edge: INK });
};
export const can =
  (tilt: number, drops = 0): Held =>
  (sketch, x, y) => {
    sketch.tube(
      [
        [x + 3, y + 2],
        [x + 8, y - 1 + tilt * 4],
      ],
      [1, 0.8],
      RAMPS.wing.slice(0, 2),
      { edge: INK },
    );
    sketch.ball(x + 2, y + 2, 3, 2.8, RAMPS.wing, { edge: INK, turn: tilt * 0.08 });
    for (let i = 0; i < drops; i++)
      sketch.rect(x + 8 + (i % 2) * 2, y + 4 + tilt * 3 + i * 2, 1, 2, RAMPS.wing[1 + (i % 2)]);
  };
export const cob: Held = (sketch, x, y) => {
  sketch.tube(
    [
      [x - 1, y],
      [x + 5, y - 1],
    ],
    [2.3, 1.4],
    RAMPS.corn,
    { edge: INK },
  );
  sketch.tube(
    [
      [x - 2, y + 1],
      [x + 1, y + 1.4],
    ],
    [1.6, 0.6],
    RAMPS.leaf.slice(1, 4),
  );
};
export const pepper: Held = (sketch, x, y) => {
  sketch.tube(
    [
      [x, y - 1],
      [x + 3, y - 1.5],
      [x + 5, y + 0.5],
    ],
    [1.7, 0.6],
    RAMPS.chili,
    { edge: INK },
  );
  sketch.rect(x - 2, y - 2, 2, 1, RAMPS.leaf[2]);
};
export const greens: Held = (sketch, x, y) => {
  for (const [dx, dy] of [
    [-3, -5],
    [0, -7],
    [3, -5],
  ])
    sketch.tube(
      [
        [x, y],
        [x + dx, y + dy],
      ],
      [1.2, 0.6],
      RAMPS.leaf.slice(1, 4),
      { edge: INK },
    );
};

/** What goes over their head for whoever sees it from afar: a balloon with something in it. */
export function balloon(rows: string, size: number, color: Color): Sketch {
  const y = Y - 34 - size;
  const sketch = blank()
    .rect(X - 5, y, 11, 8, RAMPS.linen[4])
    .rect(X - 6, y + 1, 13, 6, RAMPS.linen[4])
    .rect(X - 1, y + 8, 3, 1, RAMPS.linen[4])
    .rect(X, y + 9, 1, 1, RAMPS.linen[4])
    .rect(X - 5, y + 7, 11, 1, RAMPS.linen[3]);
  return sketch.contour(INK).stamp(rows, { x: color }, X - 3, y + 1);
}
export const PLUG = 'x.....x .x...x. ..x.x.. .x...x. x.....x';
export const TICK = '......x .....x. x...x.. .x.x... ..x....';

export const leaves = (t: number, ramp: readonly Color[]): Frame => {
  const glow = burst(blank(), X, Y - 10, t, {
    angles: around(8, 0.06),
    reach: 20,
    flat: 0.8,
    rise: 6,
    fall: 6,
    size: 2.6,
    ramp,
  });
  if (t < 0.3) star(star(glow, X, Y - 12, 9, SIGNS.flash, 3), X, Y - 12, 5, SIGNS.spark, 1);
  return { glow };
};
