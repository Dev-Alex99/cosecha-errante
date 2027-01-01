import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, film, star, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// A generous ration: what is given shines on its way up, and when the mouth shuts on it the juice comes out at both sides.

const SIZE = { width: 190, height: 116 };
/** Where it is given from, and the mouth, as far away as what is thrown gets. */
const [X, Y] = [20, 66];
const MOUTH = { x: X + 126, y: Y + 20 };
const { corn: GRAIN, leaf: SAP, pumpkin: PULP } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** What leaves the hands: sparks going up behind it. */
const toss = (t: number): Pose => ({
  glow: [0, 1, 2, 3, 4, 5].reduce((glow, i) => {
    const at = t - i * 0.055;
    if (at < 0) return glow;
    // The same way as the fruit, which goes up and comes down.
    const x = X + 6 + 116 * at,
      y = Y - 6 - 224 * at * (1 - at * 1.107);
    return star(glow, x, y + wave(i * 0.3) * 4, [3, 1, 2, 1, 1, 0][i], i % 2 ? GRAIN[3] : SIGNS.spark);
  }, blank()),
});

/** Drops of juice that leave to both sides, up and then down, with a tail that gets shorter. */
function juice(on: Sketch, t: number): Sketch {
  for (const side of [-1, 1])
    for (const [i, [far, high]] of [
      [26, 24],
      [18, 32],
      [31, 13],
    ].entries()) {
      const at = (when: number): [number, number] => [
        MOUTH.x + side * far * when,
        MOUTH.y - high * Math.sin(when * Math.PI * 0.8) + 6 * when * when,
      ];
      const head = Math.min(1, t * 1.15 + 0.1),
        tail = Math.max(0, head - 0.36 * (1 - t * 0.85));
      const size = (3.6 - i * 0.5) * (1 - t * 0.4);
      const ramp = i === 1 ? GRAIN.slice(1) : SAP.slice(2),
        [x, y] = at(head);
      on.tube([at(tail), at((head + tail) / 2), [x, y]], [0.4, size * 0.55, size * 0.8], ramp);
      on.ball(x, y, size, size, ramp);
    }
  return on;
}

const crumbs = (on: Sketch, t: number): Sketch =>
  burst(on, MOUTH.x, MOUTH.y - 3, t, {
    angles: around(12, 0.04),
    reach: 27,
    rise: 9,
    fall: 14,
    size: 2.6,
    ramp: PULP.slice(2),
  });

const bite = (t: number, shine: number): Pose => ({
  body: crumbs(blank(), t),
  // It shines at night too: it is sap.
  glow: star(
    burst(juice(blank(), t), MOUTH.x, MOUTH.y - 6, t, {
      angles: around(7, 0.1),
      reach: 33,
      rise: 12,
      size: 1.7,
      ramp: SAP.slice(3),
    }),
    MOUTH.x,
    MOUTH.y - 8,
    shine,
    SIGNS.flash,
    shine >> 2,
  ),
});

export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    /** The first four frames last as long as the beast takes to shut its mouth: `SWALLOWS`. */
    bite: film(
      [
        toss(0.12),
        toss(0.36),
        toss(0.62),
        toss(0.88),
        bite(0.1, 12),
        bite(0.3, 7),
        bite(0.52, 4),
        bite(0.74, 0),
        bite(0.93, 0),
      ],
      { ticks: [3, 3, 3, 4, 2, 2, 3, 3, 3] },
    ),
  },
} satisfies EntityDrawing;
