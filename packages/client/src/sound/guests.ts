import type { Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// What those who stay at the inn sound like.

const COMMON = { group: 'effects', takes: 1, voices: 2, pitch: 0, gap: 60, ducks: null } as const;
const [D4, F4S, A4, B4, D5] = [293.7, 370, 440, 493.9, 587.3];

export const OF_THE_GUESTS = {
  /** A verse: a guitar under a voice without words, in the key of the music. Low, because it is heard all the time. */
  song: {
    ...COMMON,
    gain: -11,
    seconds: 2,
    priority: 1,
    distance: { full: 70, half: 110 },
    write({ tone, pluck }) {
      const tune = [A4, D5, B4];
      [D4, A4, F4S, A4].forEach((f, i) => pluck(f / 2, 0.7, 0.24, i * 0.42));
      tune.forEach((f, i) => tone('sine', f, f, 0.62, 0.2, 0.06 + i * 0.6));
      tune.forEach((f, i) => tone('triangle', f * 1.004, f, 0.5, 0.06, 0.1 + i * 0.6));
    },
  },
  /** The arm, and what it throws goes away. */
  toss: {
    ...COMMON,
    gain: -5,
    seconds: 0.4,
    priority: 2,
    pitch: 0.6,
    distance: { full: 120, half: 160 },
    write({ tone, hiss }) {
      hiss(700, 0.2, 0.4, 1700);
      tone('sine', 310, 560, 0.3, 0.16, 0.04);
    },
  },
} as const satisfies Partial<Record<SoundName, Recipe>>;
