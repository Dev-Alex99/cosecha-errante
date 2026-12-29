import type { EntityDrawing } from '../drawing.ts';
import { RAMPS, SIGNS } from '../palette.ts';
import { around, burst, flame, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// One tongue of what a player breathes after biting a chili. Many of them, one after the other, fill what it burns.

const SIZE = { width: 40, height: 44 };
const [X, Y] = [20, 34];
const { fire: FIRE } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

const embers = (on: Sketch, t: number): Sketch =>
  burst(on, X, Y - 9, t, { angles: around(7, 0.04), reach: 13, flat: 0.8, rise: 7, size: 2.6, ramp: FIRE.slice(0, 3) });

const FRAMES: Pose[] = [
  {
    glow: blank()
      .ball(X, Y - 5, 5, 5, [FIRE[2]])
      .ball(X, Y - 5, 3, 3, [SIGNS.spark]),
  },
  { glow: flame(flame(flame(blank(), X - 5, Y, 13, 0.1), X + 5, Y, 12, 0.6), X, Y + 1, 21, 0.3) },
  { glow: flame(flame(flame(blank(), X - 7, Y - 1, 12, 0.4), X + 7, Y - 1, 14, 0.9), X, Y, 25, 0.7) },
  { glow: embers(flame(flame(blank(), X - 5, Y - 7, 9, 0.7), X + 5, Y - 9, 11, 0.2), 0.45) },
  { glow: embers(blank(), 0.85) },
];

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: { lick: film(FRAMES, { ticks: [1, 2, 2, 2, 2] }) },
} satisfies EntityDrawing;
