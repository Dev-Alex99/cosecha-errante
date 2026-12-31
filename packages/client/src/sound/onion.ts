import { COMMON, EVERYWHERE, type Recipes } from './recipe.ts';

// The onion: thin paper that tears, water that jumps, and somebody who sobs and does not get to the end of the word.

/** Heard from every place of the shell, and from which side it comes. */
const SHELL = { full: 240, half: 420 } as const;

export const OF_ONION = {
  /** Two sobs that go up and break, with drops after them. */
  restlessOnion: {
    ...COMMON,
    takes: 1,
    priority: 4,
    gap: 200,
    distance: SHELL,
    gain: 2,
    seconds: 0.84,
    write({ tone, knock, hiss }) {
      for (const [at, high] of [
        [0, 1],
        [0.36, 1.12],
      ]) {
        tone('triangle', 392 * high, 494 * high, 0.11, 0.34, at);
        tone('triangle', 494 * high, 349 * high, 0.19, 0.3, at + 0.1);
        hiss(2400, 0.08, 0.1, 1500, at);
      }
      [0.24, 0.6, 0.68, 0.76].forEach((at, i) => knock(1500 + (i % 3) * 420, 0.16, at));
    },
  },
  /** The soil opens, and what comes out of it is already crying. */
  awakenOnion: {
    ...COMMON,
    group: 'effects',
    priority: 4,
    gap: 200,
    distance: SHELL,
    ducks: 'soft',
    gain: -2,
    seconds: 0.8,
    write({ tone, hiss, knock }) {
      knock(260, 0.5);
      hiss(700, 0.22, 0.4, 260);
      tone('sawtooth', 262, 523, 0.2, 0.14, 0.12);
      tone('triangle', 659, 392, 0.46, 0.34, 0.3);
      tone('triangle', 698, 415, 0.42, 0.14, 0.32);
    },
  },
  /** It breathes in three times, each one higher and with a squeak: at the end of the third it bursts. */
  onionWarn: {
    ...COMMON,
    ...EVERYWHERE,
    takes: 1,
    gain: 1,
    seconds: 0.72,
    gap: 120,
    write({ tone, hiss }) {
      [0, 0.22, 0.42].forEach((at, i) => {
        const high = 1.19 ** i;
        hiss(900 + i * 500, 0.16, 0.12 + i * 0.03, 2400 + i * 700, at);
        tone('triangle', 330 * high, 440 * high, 0.15, 0.22, at);
        // The voice breaks upwards, over everything that is heard in a fight.
        tone('sine', 1175 * high, 1568 * high, 0.17, 0.42 + i * 0.05, at);
      });
    },
  },
  onionSob: {
    ...COMMON,
    priority: 4,
    gap: 100,
    ducks: 'soft',
    gain: -2.5,
    seconds: 0.7,
    write({ tone, hiss, knock }) {
      hiss(2600, 0.3, 0.6, 600);
      tone('sawtooth', 740, 330, 0.5, 0.2);
      tone('triangle', 784, 349, 0.52, 0.36, 0.01);
      [0.3, 0.4, 0.48, 0.58].forEach((at, i) => knock(1300 + (i % 2) * 500, 0.16, at));
    },
  },
  /** Yours breaks: a crunch, and a soft rain that stays. */
  onionCry: {
    ...COMMON,
    gain: -1,
    takes: 2,
    seconds: 0.9,
    gap: 100,
    write({ hiss, knock }) {
      knock(880, 0.34);
      hiss(3000, 0.07, 0.4, 1200);
      hiss(1100, 0.75, 0.2, 2600, 0.05);
      [0.14, 0.26, 0.35, 0.47, 0.62].forEach((at, i) => knock(1400 + ((i * 3) % 4) * 260, 0.13, at));
    },
  },
  /** Dry skin that comes off in one pull. */
  onionPeel: {
    ...COMMON,
    gain: -1,
    takes: 2,
    seconds: 0.24,
    gap: 60,
    write({ hiss, knock }) {
      hiss(1800, 0.06, 0.5, 4200);
      hiss(4200, 0.14, 0.4, 1500, 0.05);
      knock(1150, 0.24, 0.02);
    },
  },
  /** A strong blow that has only found skin: a knock on something with nothing inside, and nothing else. */
  hollow: {
    ...COMMON,
    gain: 0,
    priority: 3,
    takes: 2,
    seconds: 0.26,
    gap: 60,
    write({ tone, knock }) {
      knock(190, 0.5);
      tone('triangle', 210, 128, 0.2, 0.5);
      tone('sine', 420, 262, 0.12, 0.2, 0.01);
    },
  },
  /** Somebody huge sniffs and shakes its head: two swings, with drops all around. */
  onionShake: {
    ...COMMON,
    takes: 1,
    gain: 0,
    priority: 4,
    gap: 400,
    seconds: 0.72,
    write({ tone, hiss, knock }) {
      hiss(700, 0.16, 0.4, 2100);
      [0.18, 0.4].forEach((at) => hiss(1500, 0.16, 0.4, 500, at));
      tone('sawtooth', 128, 92, 0.34, 0.22, 0.2);
      [0.24, 0.33, 0.45, 0.52, 0.6].forEach((at, i) => knock(1250 + ((i * 2) % 3) * 380, 0.16, at));
    },
  },
  /** It chews, stops, and bawls twice, low and long, as something so big would. The bites go with `crying-beast.eats`. */
  feedOnion: {
    ...COMMON,
    // It is long, and it is not given twice in a row.
    takes: 1,
    gain: -1,
    seconds: 2.5,
    voices: 2,
    gap: 120,
    ducks: 'soft',
    write({ tone, hiss, knock }) {
      // It opens its mouth.
      hiss(420, 0.16, 0.3, 900);
      knock(700, 0.3, 0.43);
      knock(610, 0.28, 0.6);
      for (const [at, long] of [
        [1.12, 0.6],
        [1.8, 0.5],
      ]) {
        hiss(500, 0.12, 0.3, 1200, at - 0.1);
        tone('sawtooth', 196, 147, long, 0.2, at);
        tone('triangle', 392, 262, long, 0.36, at);
        tone('triangle', 415, 277, long * 0.9, 0.16, at + 0.02);
      }
      [1.3, 1.45, 1.62, 1.98, 2.1, 2.24].forEach((at, i) => knock(1200 + ((i * 2) % 3) * 330, 0.12, at));
    },
  },
} satisfies Recipes;
