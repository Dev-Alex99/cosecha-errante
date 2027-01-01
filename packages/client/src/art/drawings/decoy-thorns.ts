import { BURST } from '@ce/shared';
import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, burst, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { ROSE } from '../taproot.ts';

// What is left of a decoy when its time is over: thorns everywhere, as far as they hurt.

const SIDE = (BURST.radius + 8) * 2;
const MIDDLE = SIDE / 2;
const { linen: PALE, fire: FIRE } = RAMPS;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

/** From 0 to 1, when their tips are where they no longer reach anybody. */
function fly(t: number): Pose {
  const body = blank(),
    out = 1 - (1 - t) ** 2;
  around(14, 0.03).forEach((turn, i) => {
    const a = turn * Math.PI * 2,
      tip = BURST.radius * out * (i % 2 ? 0.86 : 1),
      tail = Math.max(0, tip - 13 * (1 - t * 0.6));
    body.tube(
      [
        [MIDDLE + Math.cos(a) * tail, MIDDLE + Math.sin(a) * tail],
        [MIDDLE + Math.cos(a) * tip, MIDDLE + Math.sin(a) * tip],
      ],
      [2.6 * (1 - t * 0.5), 0.5],
      PALE.slice(1),
      { edge: INK },
    );
  });
  // Its skin.
  burst(body, MIDDLE, MIDDLE - 8, t, { angles: around(9, 0.08), reach: 28, rise: 8, fall: 12, size: 3.6, ramp: ROSE });
  const flame = 9 * (1 - t) ** 2;
  return { body, glow: flame < 1 ? undefined : blank().ball(MIDDLE, MIDDLE - 8, flame, flame, FIRE.slice(2)) };
}

export default {
  pack: 'turnip',
  size: { width: SIDE, height: SIDE },
  feet: { x: MIDDLE, y: MIDDLE },
  outline: INK,
  clips: { fly: film([0.25, 0.5, 0.7, 0.85, 0.97].map(fly), { ticks: [1, 2, 2, 3, 3] }) },
} satisfies EntityDrawing;
