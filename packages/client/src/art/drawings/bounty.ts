import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, film, star, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// Somebody with a good hand pulls out a restless plant, and it gives one more of each. A flower opens in its place: its
// petals are leaves, and it lets go of them.

const SIZE = { width: 68, height: 62 };
const [X, Y] = [34, 40];
const { leaf: LEAF, corn: GRAIN } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
/** Where its middle is, over the hole that the plant leaves. */
const HEART = Y - 6;
const FLAT = 0.62;

/** `open` goes from 0 to 1, and `off` says how far from the middle its petals are by then. */
function flower(open: number, off = 0, thin = 1): Sketch {
  const body = blank();
  const petal = (turn: number, long: number, wide: number, ramp: (typeof RAMPS)[keyof typeof RAMPS]): void => {
    const angle = (turn + off * 0.012) * Math.PI * 2,
      [c, s] = [Math.cos(angle), Math.sin(angle) * FLAT];
    const at = (far: number): [number, number] => [X + c * far, HEART + s * far];
    body.tube([at(3 + off), at(3 + off + long * 0.55), at(3 + off + long)], [0.6, wide, 0.4], ramp, { edge: INK });
  };
  // Those behind first, so that those in front go over them.
  for (const turn of around(8, 0.0625).toSorted((a, b) => Math.sin(a * Math.PI * 2) - Math.sin(b * Math.PI * 2)))
    petal(turn, 15 * open, 2.9 * thin, LEAF);
  if (off === 0) for (const turn of around(8)) petal(turn, 8 * open, 2 * thin, GRAIN);
  return body;
}

/** The light that runs along the ground, wider and thinner. */
function ring(wide: number, thick: number): Sketch {
  const [rx, ry] = [wide, wide * 0.5];
  return blank()
    .ball(X, Y, rx, ry, [GRAIN[3]])
    .repaint((color, x, y) => {
      const far = Math.hypot((x + 0.5 - X) / rx, (y + 0.5 - Y) / ry);
      return far < 1 - thick / wide ? null : color;
    });
}

const grains = (glow: Sketch, t: number): Sketch =>
  burst(glow, X, HEART, t, { angles: around(10, 0.03), reach: 27, rise: 10, fall: 6, size: 2, ramp: GRAIN.slice(2) });

const POSES: Pose[] = [
  { glow: star(star(blank(), X, HEART, 13, SIGNS.flash, 4), X, HEART, 7, SIGNS.spark, 2) },
  { ground: ring(13, 3), body: flower(0.6), glow: star(blank(), X, HEART, 5, SIGNS.spark, 2) },
  { ground: ring(21, 2.4), body: flower(1.1), glow: star(grains(blank(), 0.25), X, HEART, 4, SIGNS.flash, 2) },
  { ground: ring(27, 1.6), body: flower(1), glow: star(grains(blank(), 0.45), X, HEART, 3, SIGNS.flash, 1) },
  { body: flower(0.62, 8, 0.8), glow: grains(blank(), 0.65) },
  { body: flower(0.42, 14, 0.62), glow: grains(blank(), 0.82) },
  { body: flower(0.25, 18, 0.45), glow: grains(blank(), 0.95) },
];

export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: { bloom: film(POSES, { ticks: [1.5, 2, 2.5, 3, 2.5, 2.5, 2.5] }) },
} satisfies EntityDrawing;
