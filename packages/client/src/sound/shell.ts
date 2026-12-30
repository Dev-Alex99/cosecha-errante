import { COMMON, MELODY, type Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// What the team gets for the shell when it outlives a night: the harp that says it, the work that it takes, and the water
// that comes by itself. In D major, as the music.

const [D4, A4, D5, F5S] = [293.7, 440, 587.3, 740];
const BUILT = { ...MELODY, gain: 0, priority: 4, voices: 1, gap: 300, distance: null } as const;

export const OF_SHELL = {
  /** The harp says it. */
  boon: {
    ...BUILT,
    seconds: 1,
    write({ pluck, knock }) {
      knock(520, 0.25);
      [D4, A4, F5S].forEach((f, i) => pluck(f, 0.6, 0.22, 0.04 + i * 0.12));
      pluck(D5, 0.5, 0.16, 0.42);
    },
  },
  /** The harp again, over the hammers, and the last blow. */
  boonBuild: {
    ...BUILT,
    seconds: 1.1,
    write({ pluck, knock, hiss }) {
      hiss(420, 0.35, 0.3, 1100);
      [0.02, 0.13, 0.24, 0.42].forEach((at, i) => knock(300 + (i % 2) * 90, 0.34, at));
      [D4, A4, F5S].forEach((f, i) => pluck(f, 0.55, 0.2, 0.12 + i * 0.13));
      pluck(D5, 0.45, 0.15, 0.52);
    },
  },
  /** Softer than the water of whoever waters, and a bit later. */
  spill: {
    ...COMMON,
    gain: -3,
    seconds: 0.24,
    takes: 2,
    priority: 2,
    distance: { full: 160, half: 200 },
    write({ tone, hiss }) {
      hiss(1500, 0.16, 0.2, 2600);
      tone('sine', 520, 980, 0.1, 0.16, 0.02);
      tone('sine', 700, 1240, 0.09, 0.12, 0.13);
    },
  },
} as const satisfies Partial<Record<SoundName, Recipe>>;
