import type { BiomeId, Seeds, Village } from '@ce/shared';
import type { View } from '../render/view.ts';
import type { SoundName } from '../sound/sounds.ts';

// The two scenes of the end of a journey, second by second. As in the one that opens the game, what is seen in each
// moment depends only on that moment.

/** When something starts and when it is over. */
type Span = readonly [from: number, to: number];

/** It gets there: it stops, lies down, and the hill grows over it. */
export const ARRIVES = {
  halts: 1,
  front: [1.5, 2.6],
  rear: [2.1, 3.3],
  grows: [3.3, 5.2],
  /** The first of the buildings, and seconds to the next one. */
  builds: 3.9,
  every: 0.4,
  cheers: 3.7,
} as const satisfies Record<string, number | Span>;

/** It does not: its heart goes out, its knees give way, the lanterns go out too, and something is still green. */
export const FALLS = {
  /** Until then, from above: everybody looks at the heart, and the dark closes over it. */
  nears: [0, 0.5],
  closes: [0.05, 0.55],
  cools: [0.5, 0.85],
  seen: 0.9,
  halts: 1.3,
  front: [1.3, 1.85],
  rear: [2, 2.8],
  /** The first of the lanterns, and seconds to the next one. */
  darkens: 2.3,
  every: 0.3,
  grieves: 2.8,
  sprouts: 3.9,
} as const satisfies Record<string, number | Span>;

export interface Script {
  lasts: number;
  words: readonly (readonly [from: number, to: number, text: string])[];
  cues: readonly (readonly [at: number, sound: SoundName])[];
  /** When the ground shakes, and how strongly. */
  blows: readonly (readonly [at: number, strength: number])[];
  /** For whoever has asked for less movement: two moments of it, what is read in each one, and for how many seconds. */
  stills: readonly (readonly [at: number, seconds: number])[];
}

/** How a journey has ended. */
export interface Ended {
  won: boolean;
  biome: BiomeId;
  village: Village;
  /** The crops that it carried. */
  seeds: Seeds;
  /** Of whoever is still there. */
  colors: readonly number[];
}
/** One that is being told. */
export interface Last {
  /** Somebody has started another game, or looks at something else. */
  close: () => void;
  time: number;
}
/**
 * Tells it over the window of the results, which is the only thing that can be pressed by then, and says when it is over.
 * Null if what it cannot do without has not come: nobody waits for it.
 */
export type TellLast = (view: View, box: HTMLElement, ended: Ended, over: () => void) => Last | null;

export const SCRIPTS: Readonly<Record<'won' | 'lost', Script>> = {
  won: {
    lasts: 7,
    words: [
      [0.3, 3.2, 'Las colinas no nacen.'],
      [3.6, 6.8, 'Llegan.'],
    ],
    cues: [
      [0.15, 'hillTreads'],
      [ARRIVES.front[1] - 0.12, 'hillLands'],
      [ARRIVES.rear[1] - 0.1, 'hillTreads'],
      [ARRIVES.grows[0] + 0.1, 'hillRises'],
      [5.3, 'hillBirds'],
    ],
    blows: [
      [ARRIVES.front[1] - 0.1, 5],
      [ARRIVES.rear[1] - 0.1, 3.5],
    ],
    stills: [
      [0.9, 2.6],
      [6.5, 3],
    ],
  },
  lost: {
    lasts: 5,
    words: [[2.8, 4.9, 'Se quedó por el camino.']],
    cues: [
      // The last one: after it, nothing.
      [0, 'hillBeats'],
      [FALLS.seen + 0.1, 'hillTreads'],
      [FALLS.front[1] - 0.1, 'hillLands'],
      [FALLS.rear[1] - 0.1, 'hillTreads'],
    ],
    blows: [
      [FALLS.front[1] - 0.08, 8],
      [FALLS.rear[1] - 0.1, 5],
    ],
    stills: [
      [2, 1.8],
      [4.7, 3],
    ],
  },
};
