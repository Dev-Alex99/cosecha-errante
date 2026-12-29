import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, film, shadow, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, clods, heap, inPlot, leaves } from '../plants.ts';

// What looks the same for every crop.

const { soil: SOIL } = RAMPS;

/** The ground swells and bursts. Whoever comes out is another entity. */
function awaken(): Pose[] {
  const flash = heap(blank(), 9).ball(X, Y - 4, 7, 5, SOIL.slice(1), { edge: INK });
  return [
    { ground: shadow(blank(), X, Y, 10), body: flash },
    { ground: shadow(blank(), X, Y, 11), body: clods(leaves(blank(), 0.1, 12), 0.3, 20, 4) },
    { ground: shadow(blank(), X, Y, 11), body: clods(leaves(blank(), 0.35, 14), 0.55, 24, 4) },
    { body: clods(leaves(blank(), 0.6, 14), 0.78, 25, 3.6) },
    { body: clods(leaves(blank(), 0.9, 14), 0.98, 25, 3) },
  ];
}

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
    awaken: film(awaken().map(inPlot), { ticks: [2, 2, 3, 3, 4] }),
    drop: film([0.1, 0.45, 0.85].map(dust), { ticks: [2, 2, 3], outline: false }),
  },
} satisfies EntityDrawing;
