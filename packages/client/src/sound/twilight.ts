import { MELODY, type Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// How a night falls and how it ends, on the road: over the notes that say so, which are in synth.ts. In D major, as the music.

const [D4, F4S, A4, D5] = [293.7, 370, 440, 587.3];

export const OF_TWILIGHT = {
  /** A cold breath that comes over the shell, and the lanterns that are lit one after another, each a bit further. */
  nightfall: {
    ...MELODY,
    gain: -3,
    seconds: 1.95,
    voices: 1,
    gap: 3000,
    distance: null,
    write({ tone, hiss, knock }) {
      hiss(240, 1.3, 0.34, 620);
      hiss(620, 1.2, 0.3, 170, 1.3);
      for (let i = 0; i < 6; i++) {
        const at = 0.7 + i * 0.2,
          volume = 0.15 - i * 0.012;
        knock(1250 - i * 40, volume, at);
        hiss(2600, 0.09, volume * 0.8, 900, at + 0.02);
        tone('sine', 590 - i * 22, 560 - i * 22, 0.14, volume * 0.6, at + 0.03);
      }
    },
  },
  /** It fills its chest and sings to the light: a long note that opens, answered by the strings. */
  beastSing: {
    ...MELODY,
    gain: -2,
    seconds: 2.3,
    voices: 1,
    gap: 3000,
    distance: null,
    write({ tone, pluck, hiss }) {
      hiss(300, 0.5, 0.2, 760);
      for (const [much, volume] of [
        [1, 0.26],
        [1.5, 0.11],
        [2, 0.07],
      ]) {
        tone('triangle', 98 * much, 146.8 * much, 0.4, volume, 0.35);
        tone('triangle', 146.8 * much, 148.5 * much, 1.4, volume, 0.7);
      }
      [D4, F4S, A4, D5].forEach((f, i) => pluck(f, 0.7, 0.12, 0.95 + i * 0.2));
    },
  },
} as const satisfies Partial<Record<SoundName, Recipe>>;
