import { TICK_RATE } from '@ce/shared';
import { SIDE } from '../art/entrance/profile.ts';
import { after, chance, clamp, ease, mix } from './curves.ts';
import { MOMENTS } from './script.ts';

// How the beast is in each moment, seen from beside it. Everything is counted from the middle of the shell, on the line
// where it treads.

/** How high the shell is while it is a hill, and once it stands. */
export const LIES = 10,
  STANDS = 112;
/** Where its neck comes out of the shell, and how much higher it lies while it sleeps on the ground. */
export const NECK = { x: 322, y: 16, asleep: 40 } as const;
/** Its eye, from its neck. */
export const EYE = { x: 62, y: 3 } as const;
/** Where a leg goes under the shell, and how far it is in its walk from the first one. The first two are of the far side. */
export const LEGS = [
  { x: -150, late: 0, far: true },
  { x: 165, late: 0.5, far: true },
  { x: -205, late: 0.5, far: false },
  { x: 205, late: 0, far: false },
] as const;
/** Ticks that a foot is on the ground in each turn of its walk, and how far back the land takes it meanwhile. */
export const TREADS = 56,
  TAKES = 82;
/** How much faster than its drawing it walks here, and the land with it. */
export const PACE = 1.35;
export const SPEED = (TAKES / TREADS) * PACE * TICK_RATE;

/** Up to there the grass comes off with the first leg. */
const BURSTS = 120;

/** How strongly the ground shakes. */
export function trembles(time: number): number {
  const { heaves, slams, settles, stands, calls } = MOMENTS;
  const strains = Math.min(ease(time, heaves, heaves + 0.5), 1 - ease(time, stands - 0.4, stands + 0.2));
  return (
    strains * 1.5 +
    after(time, slams, 9) +
    after(time, settles, 6) +
    after(time, stands, 11, 4) +
    (time > calls ? after(time, calls, 3.8, 1.8) : 0)
  );
}

/** How high each end of the shell is. */
export function lift(front: boolean, time: number): number {
  const { heaves, breaksOut, slams, settles, stands } = MOMENTS;
  if (time < heaves) return LIES;
  if (front) {
    const strains = ease(time, heaves, breaksOut) * 34,
      throws = ease(time, breaksOut, slams) * (STANDS - LIES - 34 + 9);
    return LIES + strains + throws - ease(time, slams, slams + 0.25) * 9;
  }
  // One leg first, and then with both.
  const goes = ease(time, slams + 0.7, settles) * 0.5 + ease(time, settles + 0.35, stands) * 0.5;
  return (
    mix(LIES, STANDS, goes) -
    Math.sin(clamp((time - settles) / 0.35) * Math.PI) * 5 -
    Math.sin(clamp((time - stands) / 0.45) * Math.PI) * 8
  );
}

/** When the grass at that point lets go. */
export function fallsAt(x: number): number {
  const from = SIDE.rx + 52 - x,
    loose = chance(Math.round(x / 33), 9) * 0.14;
  // Around the first leg it bursts, and then it runs back along the shell.
  if (x > BURSTS) return MOMENTS.breaksOut - 0.2 + (from / (SIDE.rx + 52 - BURSTS)) * 0.22 + loose;
  return MOMENTS.breaksOut + 0.02 + ((BURSTS - x) / (SIDE.rx + 52 + BURSTS)) * 2.4 + loose;
}
