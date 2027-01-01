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
  /** Two bites of something that crunches. */
  munch: {
    ...COMMON,
    gain: -4,
    seconds: 0.34,
    priority: 2,
    pitch: 1,
    distance: { full: 110, half: 150 },
    write({ knock, hiss }) {
      for (const at of [0, 0.15]) {
        hiss(1500, 0.3, 0.09, 900, at);
        knock(420, 0.3, at + 0.01);
        knock(760, 0.16, at + 0.045);
      }
    },
  },
  /** That of the goatherd, once for each plant that starts to follow: a low one, with a dent. */
  bell: {
    ...COMMON,
    gain: -4,
    seconds: 0.7,
    priority: 3,
    voices: 2,
    pitch: 1,
    distance: { full: 160, half: 200 },
    write({ tone, knock }) {
      knock(520, 0.2);
      tone('triangle', 560, 552, 0.55, 0.16);
      tone('sine', 845, 838, 0.3, 0.1);
    },
  },
  /** What the group has won: it pushes out of the earth, holds its breath, opens, and a hat falls on each head. */
  hatSprouts: {
    ...COMMON,
    gain: -3,
    seconds: 0.6,
    priority: 3,
    distance: { full: 200, half: 260 },
    write({ hiss, knock, tone }) {
      hiss(300, 0.35, 0.2, 900);
      [180, 230, 290].forEach((f, i) => knock(f, 0.2, i * 0.09));
      tone('triangle', D4 / 2, D4, 0.4, 0.14, 0.12);
    },
  },
  hatSwells: {
    ...COMMON,
    gain: -5,
    seconds: 1,
    priority: 3,
    distance: { full: 200, half: 260 },
    write({ tone }) {
      tone('sine', D4, A4, 0.9, 0.2);
      tone('triangle', A4 / 2, D4, 0.9, 0.1, 0.05);
    },
  },
  hatOpens: {
    ...COMMON,
    gain: -1,
    seconds: 1.3,
    priority: 4,
    distance: { full: 240, half: 300 },
    write({ hiss, pluck }) {
      hiss(2600, 0.16, 0.16, 5200);
      [D4, F4S, A4, D5].forEach((f, i) => pluck(f, 0.9, 0.26, i * 0.07));
    },
  },
  hatLands: {
    ...COMMON,
    gain: -4,
    seconds: 0.5,
    priority: 3,
    voices: 4,
    pitch: 1,
    distance: { full: 200, half: 260 },
    write({ knock, pluck }) {
      knock(340, 0.24);
      pluck(D5, 0.4, 0.18, 0.03);
    },
  },
  /** The rind that took the blow for them falls to pieces. */
  guardBreaks: {
    ...COMMON,
    gain: 0,
    seconds: 0.45,
    priority: 3,
    pitch: 0.5,
    distance: { full: 140, half: 180 },
    write({ knock, hiss, tone }) {
      tone('sine', 190, 90, 0.2, 0.4);
      hiss(900, 0.35, 0.16, 2200);
      [310, 520, 390, 640].forEach((f, i) => knock(f, 0.3 - i * 0.04, 0.02 + i * 0.07));
    },
  },
} as const satisfies Partial<Record<SoundName, Recipe>>;
