import { COMMON, EVERYWHERE, type Recipes } from './recipe.ts';

// The turnip: wet soil that somebody turns over from below, teeth on something hard, and a hollow root that knocks.

/** Heard from every place of the shell, and from which side it comes. */
const SHELL = { full: 240, half: 420 } as const;

export const OF_TURNIP = {
  /** It laughs with its mouth shut, and scratches. */
  restlessTurnip: {
    ...COMMON,
    takes: 1,
    priority: 4,
    gap: 200,
    distance: SHELL,
    gain: 2,
    seconds: 0.8,
    write({ tone, knock, hiss }) {
      [0, 0.13, 0.26, 0.46, 0.59].forEach((at, i) => {
        tone('triangle', 330 - i * 16, 262 - i * 14, 0.1, 0.36, at);
        knock(240 + (i % 2) * 60, 0.2, at + 0.02);
      });
      hiss(700, 0.7, 0.14, 1100);
    },
  },
  /** The soil opens, and it comes out with a pop, as a cork. */
  awakenTurnip: {
    ...COMMON,
    group: 'effects',
    priority: 4,
    gap: 200,
    distance: SHELL,
    ducks: 'soft',
    gain: -2,
    seconds: 0.7,
    write({ tone, hiss, knock }) {
      hiss(500, 0.24, 0.4, 220);
      knock(220, 0.5);
      tone('triangle', 196, 784, 0.12, 0.42, 0.16);
      [0.34, 0.44, 0.54].forEach((at, i) => tone('triangle', 440 - i * 50, 349 - i * 44, 0.1, 0.28, at));
    },
  },
  /** It goes down turning. */
  turnipDig: {
    ...COMMON,
    takes: 2,
    gain: -1,
    seconds: 0.36,
    gap: 80,
    write({ tone, hiss }) {
      [0, 0.1, 0.2].forEach((at, i) => hiss(1300 - i * 320, 0.09, 0.42, 600 - i * 120, at));
      tone('triangle', 330, 98, 0.32, 0.26);
    },
  },
  /** The ground trembles under whoever is there, higher and faster until it bites. */
  turnipRise: {
    ...COMMON,
    ...EVERYWHERE,
    takes: 1,
    gain: 1,
    seconds: 0.6,
    gap: 120,
    write({ tone, hiss, knock }) {
      [0, 0.16, 0.29, 0.39, 0.47, 0.53].forEach((at, i) => {
        const high = 1.13 ** i;
        knock(150 * high, 0.34, at);
        // Over everything that is heard in a fight.
        tone('sine', 988 * high, 1319 * high, 0.07, 0.38 + i * 0.03, at);
      });
      hiss(400, 0.58, 0.2, 2200);
    },
  },
  turnipSnap: {
    ...COMMON,
    priority: 4,
    gap: 100,
    ducks: 'soft',
    gain: -2,
    seconds: 0.4,
    write({ tone, hiss, knock }) {
      hiss(900, 0.2, 0.55, 260);
      tone('triangle', 165, 523, 0.09, 0.34);
      // Its teeth shut on nothing, or on somebody.
      knock(1250, 0.5, 0.1);
      knock(840, 0.42, 0.12);
    },
  },
  /** A whistle that goes round and round. */
  turnipDizzy: {
    ...COMMON,
    takes: 1,
    gain: -3,
    seconds: 1.1,
    gap: 200,
    write({ tone }) {
      for (const at of [0, 0.36, 0.72]) {
        tone('sine', 660, 880, 0.18, 0.24, at);
        tone('sine', 880, 660, 0.18, 0.24, at + 0.18);
      }
    },
  },
  /** It sticks in the ground, and its flame catches. */
  decoyLands: {
    ...COMMON,
    takes: 2,
    gain: 0,
    seconds: 0.5,
    gap: 80,
    write({ hiss, knock, tone }) {
      knock(160, 0.55);
      knock(420, 0.24, 0.03);
      hiss(600, 0.14, 0.34, 260);
      hiss(1500, 0.28, 0.18, 3200, 0.14);
      tone('triangle', 392, 587, 0.24, 0.2, 0.16);
    },
  },
  /** Teeth on something hard. */
  decoyBitten: {
    ...COMMON,
    takes: 3,
    gain: -3,
    seconds: 0.2,
    gap: 60,
    write({ knock, hiss }) {
      knock(980, 0.4);
      knock(700, 0.3, 0.05);
      hiss(2200, 0.08, 0.3, 1100, 0.02);
    },
  },
  decoyGone: {
    ...COMMON,
    takes: 1,
    gain: -1,
    seconds: 0.6,
    gap: 100,
    write({ knock, hiss, tone }) {
      knock(520, 0.45);
      knock(330, 0.4, 0.06);
      tone('triangle', 587, 220, 0.3, 0.26, 0.04);
      // Its flame.
      hiss(2600, 0.4, 0.2, 700, 0.12);
    },
  },
  /** Its skin creaks, higher and higher. */
  decoySwells: {
    ...COMMON,
    takes: 1,
    gain: -2,
    seconds: 0.5,
    gap: 100,
    write({ tone, hiss }) {
      for (let i = 0; i < 6; i++) tone('triangle', 262 * 1.12 ** i, 330 * 1.12 ** i, 0.07, 0.24 + i * 0.03, i * 0.08);
      hiss(500, 0.46, 0.16, 2600);
    },
  },
  decoyBursts: {
    ...COMMON,
    takes: 2,
    priority: 4,
    gap: 80,
    ducks: 'soft',
    gain: 0,
    seconds: 0.5,
    write({ knock, hiss, tone }) {
      knock(140, 0.6);
      hiss(1800, 0.2, 0.5, 420);
      tone('triangle', 392, 98, 0.16, 0.34);
      // Thorns that stick all around.
      [0.1, 0.15, 0.19, 0.25, 0.32].forEach((at, i) => knock(900 + (i % 3) * 240, 0.26 - i * 0.03, at));
    },
  },
  /** It bites something too hard: its teeth grind, and something grows with a creak. */
  feedTurnip: {
    ...COMMON,
    takes: 1,
    gain: -1,
    seconds: 1.5,
    voices: 2,
    gap: 120,
    ducks: 'soft',
    write({ hiss, knock, tone }) {
      hiss(420, 0.16, 0.3, 900);
      knock(900, 0.42, 0.43);
      knock(1100, 0.34, 0.5);
      // On edge.
      for (let i = 0; i < 6; i++) {
        const at = 0.78 + i * 0.07;
        hiss(3000 + (i % 2) * 700, 0.05, 0.26, 2400, at);
        knock(1300 + (i % 2) * 260, 0.16, at);
      }
      [0, 1, 2, 3].forEach((i) => tone('sawtooth', 110 * 1.19 ** i, 147 * 1.19 ** i, 0.07, 0.18, 1.2 + i * 0.05));
    },
  },
} satisfies Recipes;
