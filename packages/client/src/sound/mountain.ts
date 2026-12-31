import { COMMON, EVERYWHERE, MELODY, type Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// What sounds at the pass, where the journey ends: low horns of shell and big strings, wider than those of the farm. In D
// major until the last night, which takes the third away and leaves it without light.

const [D2, A2, D3, A3, D4, F4N, F4S, A4, D5] = [73.4, 110, 146.8, 220, 293.7, 349.2, 370, 440, 587.3];

export const MADE_OF_STONE = {
  /** A horn a long way ahead, and its echo. */
  nearPass: {
    ...MELODY,
    gain: -2,
    seconds: 1.7,
    voices: 1,
    priority: 4,
    distance: null,
    ducks: 'soft',
    write({ tone, pluck }) {
      for (const [at, loud] of [
        [0, 1],
        [0.75, 0.4],
      ]) {
        tone('triangle', D3, D3, 0.9, 0.42 * loud, at);
        tone('triangle', A3, A3, 0.8, 0.26 * loud, at + 0.12);
        tone('sine', D4, D4, 0.7, 0.2 * loud, at + 0.12);
      }
      pluck(A4, 0.6, 0.16, 0.5);
      pluck(D5, 0.8, 0.16, 0.68);
    },
  },
  /** Four feet that stop, one after another, stones that roll, and the whole chord. */
  arrivePass: {
    ...MELODY,
    gain: -2,
    seconds: 2.46,
    voices: 1,
    priority: 5,
    distance: null,
    ducks: 'hard',
    write({ tone, hiss, knock, pluck }) {
      [0, 0.16, 0.38, 0.62].forEach((at, i) => {
        tone('sine', 105 - i * 8, 38, 0.34, 0.75, at);
        hiss(420 - i * 50, 0.26, 0.5, 120, at);
      });
      [0.72, 0.86, 0.95, 1.12, 1.2, 1.42].forEach((at, i) => knock(300 + ((i * 137) % 260), 0.26 - i * 0.03, at));
      tone('triangle', D3, D3, 1.6, 0.34, 0.8);
      tone('triangle', A3, A3, 1.5, 0.24, 0.9);
      [D4, F4S, A4, D5].forEach((f, i) => pluck(f, 1.1, 0.2, 0.95 + i * 0.13));
    },
  },
  /** The light goes: the horn of the night, deeper and twice, over a drum that does not hurry. */
  lastNight: {
    ...MELODY,
    ...EVERYWHERE,
    gain: -2.5,
    seconds: 2.62,
    voices: 1,
    write({ tone, hiss, knock }) {
      for (const at of [0, 0.9, 1.8]) {
        tone('sine', 88, 40, 0.5, 0.75, at);
        knock(190, 0.4, at);
        hiss(260, 0.3, 0.4, 90, at);
      }
      tone('sawtooth', D3, 142, 1.3, 0.16, 0.05);
      tone('sawtooth', A2, 106, 1.3, 0.16, 0.05);
      tone('sawtooth', F4N / 2, F4N / 2.1, 1.5, 0.15, 1);
      tone('sawtooth', D2, D2 * 0.94, 1.7, 0.2, 1);
      tone('triangle', D4, D4 * 0.94, 1.3, 0.14, 1.05);
      hiss(700, 1.6, 0.16, 240, 1.1);
    },
  },
  /** The third comes back: light between the rocks, horns that open one over another, and strings that go up with it. */
  passOpens: {
    ...MELODY,
    gain: -2,
    seconds: 3.1,
    voices: 1,
    priority: 5,
    distance: null,
    ducks: 'hard',
    write({ tone, hiss, knock, pluck }) {
      // The rocks give way.
      tone('sine', 62, 34, 0.7, 0.7);
      hiss(240, 1, 0.42, 1500);
      [0.08, 0.2, 0.31, 0.5].forEach((at, i) => knock(280 + ((i * 137) % 240), 0.24 - i * 0.04, at));
      for (const [f, at, loud] of [
        [D3, 0.35, 0.34],
        [A3, 0.6, 0.26],
        [D4, 0.85, 0.2],
        [F4S, 1.1, 0.17],
      ])
        tone('triangle', f, f, 2.9 - at, loud, at);
      [D4, F4S, A4, D5, F4S * 2, A4 * 2].forEach((f, i) => pluck(f, 1.2, 0.2, 0.9 + i * 0.16));
    },
  },
  /** Claws on the shell, more and more, under a growl that goes up. It comes from where they do. */
  assault: {
    ...COMMON,
    gain: 0.5,
    seconds: 1.61,
    takes: 2,
    priority: 4,
    voices: 2,
    gap: 700,
    pitch: 0.4,
    distance: { full: 220, half: 260 },
    ducks: 'soft',
    write({ tone, hiss, knock }) {
      let at = 0;
      for (let i = 0; at < 1.5; i++) {
        knock(620 + ((i * 211) % 520), 0.12 + at * 0.16, at);
        at += 0.17 - at * 0.075;
      }
      tone('sawtooth', 82, 168, 1.6, 0.2);
      tone('sawtooth', 87, 176, 1.5, 0.14, 0.08);
      hiss(500, 0.95, 0.24, 1500, 0.5);
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
