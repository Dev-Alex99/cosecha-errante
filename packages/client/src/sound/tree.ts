import type { Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// The tree that tells a journey: wood that stretches, and a string for each day. In the key of the music. As in
// village.ts, nothing here comes from the rest of the sounds.

const [B3, D4, F4S, A4, B4, D5, F5S, A5] = [246.9, 293.7, 370, 440, 493.9, 587.3, 740, 880];
const PAGE = {
  group: 'interface',
  takes: 1,
  priority: 4,
  voices: 1,
  pitch: 0,
  gap: 80,
  distance: null,
  ducks: null,
} as const;

export const OF_THE_TREE = {
  /** The root goes up from the heart, and its bark creaks. */
  treeGrows: {
    ...PAGE,
    gain: -3,
    seconds: 3,
    gap: 3000,
    write({ hiss, knock, tone }) {
      hiss(220, 2.7, 0.24, 820);
      tone('triangle', 74, 110, 2.4, 0.22);
      [190, 240, 210, 280].forEach((f, i) => knock(f, 0.18, 0.12 + i * 0.5));
    },
  },
  /** A day in flower. Each one goes higher than the one before: see `Ending`. */
  dayBlooms: {
    ...PAGE,
    gain: -2,
    seconds: 0.7,
    voices: 4,
    write({ pluck, hiss }) {
      hiss(1600, 0.08, 0.06, 2600);
      pluck(D4, 0.6, 0.24);
    },
  },
  /** A day with nothing left on it: a dry twig. */
  dayWithers: {
    ...PAGE,
    gain: -3,
    seconds: 0.3,
    voices: 2,
    write({ knock, hiss }) {
      knock(520, 0.2);
      knock(390, 0.16, 0.05);
      hiss(900, 0.12, 0.08, 400, 0.02);
    },
  },
  /** The flower at the top, which is the Queen's: all the strings at once. */
  treeBlooms: {
    ...PAGE,
    gain: -1,
    seconds: 1.8,
    write({ pluck, hiss }) {
      hiss(700, 0.7, 0.16, 3200);
      [D4, A4, D5, F5S, A5].forEach((f, i) => pluck(f, 1.4, 0.16, i * 0.05));
    },
  },
  /** The green shoot of whoever did not get there: three strings that go up and stay open. */
  treeSprouts: {
    ...PAGE,
    gain: -1,
    seconds: 1.5,
    write({ pluck }) {
      [B3, F4S, B4].forEach((f, i) => pluck(f, 0.9, 0.2, i * 0.17));
    },
  },
} as const satisfies Partial<Record<SoundName, Recipe>>;
