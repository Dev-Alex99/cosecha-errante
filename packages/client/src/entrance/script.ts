import type { SoundName } from '../sound/sounds.ts';
import { clamp } from '../hill/curves.ts';

// The scene that opens the game, second by second. What is seen in each moment depends only on that moment, so that it
// can be started, skipped or held at any of them.

/** On the shell: what is in the middle, and how many times closer than the menu. */
export type Close = readonly [x: number, y: number, close: number];

/** When each shot starts, in seconds. */
export const CUTS = {
  /** On the shell, from above: the garden of somebody who has always lived on that hill. */
  farm: 0,
  /** Something beats under it. */
  beats: 2.7,
  /** The same hill, from beside it. */
  hill: 4.1,
  /** One of its stones is an eyelid. */
  eye: 6.3,
  /** The first leg comes out of the ground. */
  leg: 8.9,
  /** All of it gets up. */
  rises: 10.6,
  /** It walks through the three lands of those that stayed on the way. */
  forest: 16.9,
  fire: 19.1,
  ice: 20.8,
  /** Again on the shell, with the last light of the day: somebody feeds it. */
  feed: 22.5,
  /** What was not harvested wakes up. */
  night: 25.7,
  /** The sun comes up, and the camera goes back to where the menu is. */
  dawn: 30.1,
  ends: 34,
} as const;
export type Shot = Exclude<keyof typeof CUTS, 'ends'>;
const ORDER = Object.keys(CUTS).filter((name): name is Shot => name !== 'ends');

export const shotAt = (time: number): Shot => ORDER.findLast((name) => time >= CUTS[name]) ?? 'farm';

/** What happens inside the shots, in seconds. */
export const MOMENTS = {
  thuds: [3, 3.75],
  opens: 7.4,
  flies: 7.85,
  heaves: 9.1,
  breaksOut: 9.65,
  slams: 10.05,
  /** One of the legs behind. */
  settles: 11.6,
  stands: 12.9,
  /** After a second in which nothing moves. */
  calls: 14.2,
} as const;

/** What sounds, and when. */
export const CUES: readonly (readonly [at: number, sound: SoundName])[] = [
  [MOMENTS.thuds[0], 'hillBeats'],
  [MOMENTS.thuds[1], 'hillBeats'],
  [MOMENTS.opens - 0.7, 'hillBeats'],
  [MOMENTS.opens, 'hillOpens'],
  [MOMENTS.flies, 'hillBirds'],
  [MOMENTS.heaves, 'hillStrains'],
  [MOMENTS.breaksOut, 'hillBreaks'],
  [MOMENTS.slams, 'hillLands'],
  [MOMENTS.slams + 0.6, 'hillRises'],
  [MOMENTS.settles, 'hillTreads'],
  [MOMENTS.stands, 'hillLands'],
  [MOMENTS.calls, 'hillCalls'],
  [CUTS.forest + 0.5, 'hillTreads'],
  [CUTS.forest + 1.9, 'hillTreads'],
  [CUTS.fire - 0.2, 'hillPasses'],
  [CUTS.fire + 0.6, 'hillTreads'],
  [CUTS.ice - 0.2, 'hillPasses'],
  [CUTS.ice + 0.1, 'hillTreads'],
  [CUTS.ice + 1.5, 'hillTreads'],
  [CUTS.night, 'night'],
  [CUTS.dawn - 0.2, 'dawn'],
];

/** What is read, and for how long: in fewer words, the same as the story that the menu tells. */
export const WORDS: readonly (readonly [from: number, to: number, text: string])[] = [
  [0.4, 3.4, 'Las colinas no nacen.'],
  [15.3, 16.8, 'Llegan.'],
  [17.1, 19.1, 'La tuya se enfría. Esta aún anda.'],
  [19.4, 22.3, 'Acompáñala a través de tres tierras.'],
  [22.9, 25.5, 'Come lo que plantas en su lomo.'],
  [26.7, 29.8, 'Lo que espera de más se levanta.'],
  [30.9, 33.4, 'Si llega al amanecer, ya tendrás casa.'],
];
export const wordsAt = (time: number): string => WORDS.find(([from, to]) => time >= from && time < to)?.[2] ?? '';

/** Of a shot, how far it has got: from 0 to 1. */
export function through(shot: Shot, time: number): number {
  const from = CUTS[shot],
    next = ORDER[ORDER.indexOf(shot) + 1];
  return clamp((time - from) / ((next ? CUTS[next] : CUTS.ends) - from));
}

/** For whoever has asked for less movement: the moments that tell it, for how many seconds each one, and what is heard. */
export const STILLS: readonly (readonly [at: number, seconds: number, sound: SoundName | null])[] = [
  [2.2, 2.8, null],
  [5.3, 1.8, 'hillBeats'],
  [8.2, 1.8, 'hillOpens'],
  [15.6, 2.6, 'hillCalls'],
  [18.3, 3, null],
  [20.1, 2.2, null],
  [21.8, 2.2, null],
  [25, 3.2, null],
  [28.9, 3.4, 'night'],
  [33.3, 3, 'dawn'],
];
/** Seconds in which each of them comes out of the dark, and goes back to it. */
const FADES = 0.4;
/** How dark it is after that long: they do not take the place of each other at once. */
export function betweenStills(seconds: number): number {
  let ends = 0;
  for (const [, lasts] of STILLS) {
    const from = ends;
    ends += lasts;
    if (seconds < ends) return clamp(1 - Math.min(seconds - from, ends - seconds) / FADES);
  }
  return 0;
}
/** Which of them is seen after that long. As many as there are once all of them have been. */
export function stillAt(seconds: number): number {
  let ends = 0;
  const at = STILLS.findIndex(([, lasts]) => seconds < (ends += lasts));
  return at < 0 ? STILLS.length : at;
}
