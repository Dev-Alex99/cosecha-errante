import { Phase, isLastNight, type Snapshot } from '@ce/shared';
import { RAMPS, colour } from '../art/palette.ts';
import type { LastSky, Sky } from './sky.ts';

// Where a stretch of the journey ends: the mountains that the beast gets to. What is seen, heard and said there is in
// passing.ts, and arrives with its own part of the code.

export const DUST = colour(RAMPS.soil[4]);
/** Seconds until the sun comes up: when the gown of the Queen breaks, in her clip. It is the light that was in it. */
export const SUN_COMES = 1.15;
/**
 * Seconds after which the beast sets off again, those that it takes to get to its usual pace, and until when what there is
 * beyond the pass is new.
 */
export const ONWARD = { from: 3.9, eases: 1.6, lasts: 18 } as const;
/** The way down to the village: its steps, and the seconds that the beast takes to set off and to stop. */
export const DOWNHILL = { steps: 3.6, eases: 1.2 } as const;
/** Seconds that the false dawn of the last night lasts, and those that its light takes to go. */
export const FALSE_DAWN = { until: 2.7, goes: 0.8 } as const;
/**
 * What there is to see on the shell before how the journey ends is told, in ms: by then the light has taken all that the
 * night had left.
 */
export const DAWN_LASTS = 4500;

/** Seconds from when everybody wakes up in another land until it is told which one it is. */
export const NEXT = 1.5;
/**
 * What is said, for how many seconds, what grows over it in the largest letters, whether the map of the journey comes out
 * when that goes away, and whether it warns of a danger, which nothing that is good to know takes the place of.
 */
export type News = readonly [text: string, seconds?: number, word?: string, map?: boolean, danger?: boolean];
/** At the village: when the beast lies down there, and to whoever comes in later or goes on with a journey of another day. */
export const RESTS_NEWS: News = [
  'La bestia descansa hasta el anochecer: entrega cosecha para reconstruirlo',
  5,
  'El pueblo',
  true,
];
/** The end of the whole journey. */
export const WON_NEWS: News = ['El último paso se abre', 4, '¡Amanece!'];

/** The false one: in small, because of all there is to see on the shell. */
export const FALSE_NEWS: News = ['¡Amanece! El último paso se abre', 1.6];

/** The one there is over the beast. None of its own until the last night: then it is that of the place it walks through. `dawns`: the light of the sun is still coming in through the pass. */
export function skyOf(s: Pick<Snapshot, 'phase' | 'leg'> | null, { falls, ends }: LastSky, dawns = false): Sky | null {
  if (dawns) return ends;
  if (!s || !isLastNight(s.leg)) return null;
  return s.phase === Phase.Won ? ends : falls;
}
