import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { burst, cycle, film, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { ROSE } from '../taproot.ts';

// What comes out of the heart of a beast that has eaten a turnip, over it: thorns of root, pale as its teeth.

const SIZE = { width: 76, height: 76 };
/** Where the heart stands, as in heart.ts. */
const [X, Y] = [38, 60];
const { linen: PALE } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** Where each one comes out, from the foot of the heart, and where it points to. */
const THORNS = [
  [-15, 30, -0.97, -0.45],
  [15, 30, 0.97, -0.45],
  [-15, 22, -1, 0.05],
  [15, 22, 1, 0.05],
  [-11, 14, -0.9, 0.42],
  [11, 14, 0.9, 0.42],
  [-10, 35, -0.5, -0.9],
  [10, 35, 0.5, -0.9],
  [-6, 7, -0.7, 0.55],
  [6, 7, 0.7, 0.55],
] as const;

/** `out`: from 0, inside, to 1. */
function thorns(out: number, turn = 0): Sketch {
  const body = blank();
  THORNS.forEach(([dx, up, ax, ay], i) => {
    const long = (i % 2 ? 9 : 10) * out + wave(turn + i * 0.13) * 0.7 * out,
      [x, y] = [X + dx, Y - up];
    if (long < 1.5) return;
    body.tube(
      [
        [x - ax * 3, y - ay * 3],
        [x + ax * long, y + ay * long],
      ],
      [2.6, 0.5],
      PALE.slice(1),
      { edge: INK },
    );
    body.dot(x, y, ROSE[1]).dot(x + ax, y + ay, ROSE[2]);
  });
  return body;
}
const falls = (t: number): Pose => ({
  body: burst(blank(), X, Y - 22, t, {
    angles: [0.5, 0.58, 0.68, 0.82, 0.92, 1],
    reach: 26,
    fall: 24,
    size: 2.4,
    ramp: PALE.slice(1),
  }),
});

export default {
  pack: 'turnip',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    /** All at once, further than they stay. */
    grows: film([{ body: thorns(0.4) }, { body: thorns(1.45) }, { body: thorns(1.15) }], { ticks: [2, 3, 2] }),
    stays: film(
      cycle(4, (turn) => ({ body: thorns(1, turn) })),
      { ticks: 6, loop: true },
    ),
    /** The last seconds: they go in and out. */
    thin: film([{ body: thorns(0.9) }, { body: thorns(0.5) }], { ticks: 5, loop: true }),
    falls: film([falls(0.15), falls(0.45), falls(0.8)], { ticks: [2, 3, 4] }),
  },
} satisfies EntityDrawing;
