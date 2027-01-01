import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, cycle, film, shadow, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank } from '../plants.ts';
import { lantern } from '../taproot.ts';

// A carved turnip with a light inside, as the lanterns of old: whoever comes from below cannot help but go and bite it.

const { fire: FIRE, soil: SOIL, linen: PALE, leaf: LEAF } = RAMPS;

function stuck(eaten: number, late: number, lean = 0, swollen = 0): Pose {
  const body = blank(),
    glow = blank();
  lantern(body, glow, { x: X, y: Y, eaten, late, lean, long: 4, swollen });
  // The soil that it has lifted.
  around(5, 0.06).forEach((turn, i) => {
    const a = turn * Math.PI * 2;
    body.ball(X + Math.cos(a) * 11, Y + Math.sin(a) * 3, 2.4 - (i % 2) * 0.5, 1.8, SOIL.slice(1, 4), { edge: INK });
  });
  return { ground: shadow(blank(), X, Y, 12), body, glow };
}
/** The less is left of it, the faster it shivers. */
const left = (eaten: number, ticks: number) =>
  film(
    cycle(4, (turn) => stuck(eaten, turn, eaten ? wave(turn) * (0.5 + eaten * 0.3) : 0)),
    { ticks, loop: true },
  );

const crumbs = (t: number, many: number, reach: number, size: number): Pose => ({
  body: burst(blank(), X, Y - 12, t, {
    angles: around(many, 0.03),
    reach,
    fall: reach * 0.6,
    rise: 6,
    size,
    ramp: PALE.slice(1),
  }),
});

export default {
  pack: 'turnip',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    whole: left(0, 5),
    bitten: left(1, 4),
    gnawed: left(2, 4),
    rind: left(4, 3),
    /** Its last half second: it swells, and shivers from side to side. */
    swells: film(
      [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1, 1].map((t, i) => stuck(4, i / 4, (i % 2 ? 1 : -1) * (0.6 + t), t)),
      { ticks: [3, 2, 2, 2, 2, 2, 2, 2], impact: 7 },
    ),
    /** It sticks in the ground. */
    lands: film(
      [0.15, 0.4, 0.65, 0.9].map((t) => ({
        body: burst(blank(), X, Y - 1, t, {
          angles: around(8, 0.5),
          reach: 18,
          flat: 0.5,
          rise: 9,
          size: 2.8,
          ramp: SOIL.slice(1),
        }),
      })),
      { ticks: [2, 2, 3, 3] },
    ),
    /** Somebody has taken a piece of it. */
    bite: film([crumbs(0.2, 5, 13, 2.2), crumbs(0.5, 5, 13, 2), crumbs(0.8, 5, 13, 1.6)], { ticks: [2, 2, 3] }),
    /** Nothing is left: its flame goes out upwards. */
    gone: film(
      [0.1, 0.35, 0.6, 0.85].map((t) => {
        const { body } = crumbs(t, 10, 22, 3.2);
        burst(body!, X, Y - 15, t, {
          angles: [0.6, 0.75, 0.9],
          reach: 14,
          rise: 4,
          fall: 10,
          size: 2,
          ramp: LEAF.slice(1),
        });
        return {
          body,
          glow: blank().ball(X, Y - 12 - t * 16, 3 * (1 - t), 4.5 * (1 - t), [FIRE[t < 0.5 ? 3 : 2]]),
        };
      }),
      { ticks: 3 },
    ),
  },
} satisfies EntityDrawing;
