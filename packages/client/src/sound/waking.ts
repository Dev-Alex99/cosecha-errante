import { COMMON, MELODY, type Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// A plant that is about to wake up: strings that do not agree and get tighter, over a ground that beats. Whoever gets
// there resolves them in D major, as the music.

const [D4, F4S, A4, D5, F5S, A5, D6] = [293.7, 370, 440, 587.3, 740, 880, 1174.7];
/** Heard from every place of the shell, and from which side it comes. */
const SHELL = { full: 240, half: 420 } as const;
/** What each crop says when it gets restless. Whoever has learnt it knows which one it is without looking. */
const CALL = { ...COMMON, seconds: 0.9, takes: 2, pitch: 0.3, priority: 4, gap: 200, distance: SHELL } as const;
const BEAT = { ...COMMON, takes: 2, pitch: 0.2, priority: 4, voices: 1, distance: SHELL } as const;

export const OF_WAKING = {
  /** Dry grains that jump on wood, more and more of them, and a string that does not know where to go. */
  restlessCorn: {
    ...CALL,
    gain: 3,
    write({ knock, pluck }) {
      [0, 0.2, 0.36, 0.48, 0.57, 0.64, 0.7].forEach((at, i) => knock(1250 + (i % 3) * 340, 0.3, at));
      [0, 0.24, 0.44].forEach((at, i) => pluck(i % 2 ? 392 : F4S, 0.36, 0.26, at));
    },
  },
  /** Something that sizzles and climbs. */
  restlessChili: {
    ...CALL,
    gain: 3,
    write({ hiss, tone, pluck }) {
      hiss(1500, 0.85, 0.3, 5200);
      tone('sawtooth', 311, 622, 0.8, 0.1);
      [0, 0.18, 0.33, 0.45].forEach((at, i) => pluck(D4 * 1.0595 ** (i * 3), 0.26, 0.24, at));
    },
  },
  /** A big hollow thing that is knocked from inside. */
  restlessPumpkin: {
    ...CALL,
    gain: 0.7,
    write({ knock, tone, hiss }) {
      for (const [at, high] of [
        [0, 1],
        [0.16, 0.84],
        [0.46, 1.06],
        [0.62, 0.9],
      ]) {
        knock(196 * high, 0.65, at);
        knock(520 * high, 0.22, at);
        hiss(600, 0.12, 0.2, 260, at);
      }
      tone('sawtooth', 98, 131, 0.85, 0.12);
    },
  },

  /** The ground beats twice, as a heart. A phone gives back only what is over 450 Hz. */
  wakingBeat: {
    ...BEAT,
    gain: -1,
    seconds: 0.36,
    write({ knock, tone, pluck }) {
      tone('sine', 96, 52, 0.2, 0.7);
      knock(480, 0.26);
      tone('sine', 82, 46, 0.2, 0.5, 0.15);
      knock(420, 0.18, 0.15);
      pluck(F4S, 0.3, 0.09);
    },
  },
  /** It pushes: the soil creaks, and the string is tighter. */
  wakingRise: {
    ...BEAT,
    gain: -0.7,
    seconds: 0.36,
    write({ knock, tone, pluck, hiss }) {
      tone('sine', 112, 56, 0.2, 0.75);
      knock(560, 0.3);
      tone('sine', 96, 50, 0.18, 0.5, 0.13);
      knock(500, 0.22, 0.13);
      pluck(A4, 0.3, 0.13);
      pluck(A4 * 1.0595, 0.3, 0.11, 0.02);
      hiss(900, 0.3, 0.16, 1700);
    },
  },
  /** The last ones, which are almost a roll. */
  wakingLast: {
    ...BEAT,
    gain: 0,
    seconds: 0.32,
    priority: 5,
    write({ knock, tone, pluck, hiss }) {
      tone('sine', 130, 62, 0.18, 0.8);
      knock(690, 0.34);
      tone('sine', 116, 58, 0.16, 0.6, 0.11);
      knock(620, 0.28, 0.11);
      pluck(D5, 0.26, 0.17);
      pluck(D5 * 1.0595, 0.26, 0.16, 0.02);
      hiss(1300, 0.28, 0.22, 2600);
    },
  },
  /** It takes a breath, each time shorter and higher, and there is nothing under it: it ends when it wakes up. */
  wakingGather: {
    ...BEAT,
    gain: 2,
    seconds: 0.7,
    pitch: 0,
    priority: 5,
    write({ hiss, tone }) {
      // Everything here fades, so what grows is made of parts, each one louder.
      const PARTS = 9;
      for (let i = 0; i < PARTS; i++) {
        const at = (i / PARTS) * 0.62,
          strong = (i + 1) / PARTS;
        hiss(500 + i * 380, 0.13, 0.1 + 0.5 * strong, 700 + i * 420, at);
        tone('triangle', 220 * 1.09 ** i, 220 * 1.09 ** (i + 1), 0.11, 0.05 + 0.2 * strong, at);
      }
    },
  },

  /** The two strings that did not agree find their place. */
  saved: {
    ...MELODY,
    gain: 0,
    seconds: 0.8,
    priority: 4,
    distance: SHELL,
    write({ pluck, hiss }) {
      hiss(1800, 0.3, 0.12, 600);
      [F4S, A4, D5].forEach((f, i) => pluck(f, 0.55, 0.24, i * 0.06));
    },
  },
  /** The same, and all that it was going to let out goes up with it. */
  justInTime: {
    ...MELODY,
    gain: -0.5,
    seconds: 1.5,
    priority: 5,
    distance: SHELL,
    ducks: 'soft',
    write({ pluck, knock, hiss, tone }) {
      knock(230, 0.6);
      knock(640, 0.3);
      hiss(700, 0.5, 0.25, 4200);
      tone('sine', D4 / 2, D4 / 2, 1.1, 0.35, 0.05);
      [D4, A4, D5, F5S, A5, D6].forEach((f, i) => pluck(f, 0.8, 0.24, 0.04 + i * 0.065));
      [F5S, D6].forEach((f, i) => pluck(f, 0.7, 0.14, 0.6 + i * 0.09));
    },
  },
} as const satisfies Partial<Record<SoundName, Recipe>>;
