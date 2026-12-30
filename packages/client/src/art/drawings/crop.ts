import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, film, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank } from '../plants.ts';

// What looks the same for every crop.

const { soil: SOIL } = RAMPS;

/** What is picked up falls on the ground: a ring of dust that opens. */
const dust = (t: number): Pose => ({
  body: burst(blank(), X, Y, t, {
    angles: around(8, 0.03),
    reach: 11,
    flat: 0.4,
    rise: 1,
    size: 2.1,
    ramp: SOIL.slice(2),
  }),
});

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    drop: film([0.1, 0.45, 0.85].map(dust), { ticks: [2, 2, 3], outline: false }),
  },
} satisfies EntityDrawing;
