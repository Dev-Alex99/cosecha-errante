import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, type Ramp } from '../palette.ts';
import { around, burst, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What jumps off whoever takes a blow, whatever gave it: a few crumbs of what its body is made of.

const SIDE = 40;
const [X, Y] = [20, 28];
/** The middle of a body, over its feet. */
const CHEST = 8;

const crumbs = (ramp: Ramp): Pose[] =>
  [0.25, 0.6, 0.92].map((t) => ({
    body: burst(new Sketch(SIDE, SIDE), X, Y - CHEST, t, {
      angles: around(6, 0.04),
      reach: 13,
      flat: 0.7,
      fall: 8,
      rise: 2,
      size: 1.9,
      ramp,
    }),
  }));

export default {
  pack: 'start',
  size: { width: SIDE, height: SIDE },
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    parasite: film(crumbs(RAMPS.tick.slice(1)), { ticks: [1, 1.5, 1.5] }),
    plant: film(crumbs([RAMPS.leaf[2], RAMPS.leaf[3], RAMPS.corn[3]]), { ticks: [1, 1.5, 1.5], pack: 'day' }),
  },
} satisfies EntityDrawing;
