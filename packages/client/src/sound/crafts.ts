import { COMMON, type Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// What the upgrades of the workshop add to a fight. None of them is a warning: they stay under those.

export const OF_CRAFTS = {
  /** That of the oak sling on somebody: low, under the usual blow. */
  stoneHit: {
    ...COMMON,
    gain: 0,
    seconds: 0.18,
    priority: 1,
    voices: 3,
    pitch: 0.8,
    gap: 60,
    write({ tone, knock, hiss }) {
      tone('triangle', 170, 62, 0.17, 0.42);
      knock(410, 0.3);
      hiss(500, 0.09, 0.14, 900, 0.02);
    },
  },
  /** Slow fire that goes from one to another: a dry branch that catches. */
  catch: {
    ...COMMON,
    gain: -2,
    seconds: 0.32,
    priority: 1,
    voices: 2,
    pitch: 1,
    gap: 90,
    write({ knock, hiss }) {
      hiss(1400, 0.26, 0.24, 3600);
      [2100, 1500, 2600].forEach((f, i) => knock(f, 0.14, [0, 0.07, 0.12][i]));
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
