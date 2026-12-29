import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, cycle, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The stone of the sling, held by its middle. A shot flies this much over the place where it is.

const SIDE = 20;
const MIDDLE = SIDE / 2;
const HIGH = 5;
const STONE = [RAMPS.stripe[1], ...RAMPS.stone];
const blank = (): Sketch => new Sketch(SIDE, SIDE + 6);

/** It tumbles, longer than it is wide. */
const stone = (turn: number): Pose => ({
  body: blank().ball(MIDDLE, MIDDLE, 2.8, 2.1, STONE, { turn: turn / 2, bias: 0.15 }),
});

/** It falls to the ground and raises some dust. */
const landing = (t: number): Pose => ({
  body: burst(blank(), MIDDLE, MIDDLE + HIGH - 1, t, {
    angles: around(5, 0.55),
    reach: 6,
    flat: 0.5,
    rise: 3,
    fall: 1,
    size: 1.7,
    ramp: STONE,
  }),
});

export default {
  pack: 'start',
  size: { width: SIDE, height: SIDE + 6 },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: {
    fly: film(cycle(4, stone), { ticks: 1.5, loop: true }),
    spent: film([0.15, 0.5, 0.85].map(landing), { ticks: [1.5, 2, 2] }),
  },
} satisfies EntityDrawing;
