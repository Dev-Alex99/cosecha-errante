import { Leg, Phase, type Snapshot } from '@ce/shared';

/** The colours of the sky, as what is left of each channel of the colour by day: the sky can only darken. */
export interface Sky {
  /** Halfway to the night, and the whole night, far from every light. */
  dusk: number;
  night: number;
  /** Bodies never get darker than this, so that nobody is lost in the dark. */
  body: number;
  /** What it takes to go from day to night and back. */
  seconds: number;
}

/** That of any night. */
export const MEADOW: Sky = { dusk: 0x84608c, night: 0x463e84, body: 0xb8aede, seconds: 3 };
/** The last one falls red. */
export const LAST: Sky = { dusk: 0xa85068, night: 0x583670, body: 0xc4a8d6, seconds: 3 };
/** What it turns into when it ends: the same night, and gold until it is day. */
export const GOLDEN: Sky = { ...LAST, dusk: 0xffb878, seconds: 4 };

export function skyOf(s: Pick<Snapshot, 'phase' | 'leg'> | null): Sky {
  if (s?.leg !== Leg.LastNight) return MEADOW;
  return s.phase === Phase.Won ? GOLDEN : LAST;
}
