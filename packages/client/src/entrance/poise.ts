import { SIDE } from '../art/entrance/profile.ts';
import { after, chance, clamp, ease, mix } from '../hill/curves.ts';
import { LIES, STANDS } from '../hill/poise.ts';
import { MOMENTS } from './script.ts';

// How the beast is in each moment of the scene that opens the game. Its measures are in hill/poise.ts.

/** Its eye, from its neck. */
export const EYE = { x: 62, y: 3 } as const;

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
