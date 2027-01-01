import { COMMON, type Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// What the upgrades of the workshop add to a fight. None of them is a warning: they stay under those,
// and what is not heard often makes do with fewer takes: all of them are kept in memory.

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
    takes: 2,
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
  /** The wick of a pumpkin on the ground, for as long as it lasts: it hisses, and at the end it hurries. */
  wick: {
    ...COMMON,
    takes: 1,
    gain: -5,
    seconds: 0.7,
    priority: 1,
    voices: 2,
    pitch: 0.6,
    gap: 60,
    write({ hiss, knock }) {
      hiss(3200, 0.66, 0.12, 5200);
      for (let i = 0; i < 7; i++) knock(1700 + (i % 3) * 420, 0.05 + i * 0.01, 0.64 - 0.62 * (1 - i / 7) ** 1.7);
    },
  },
  /** Pinches of spice over what the beast eats. */
  spice: {
    ...COMMON,
    takes: 2,
    gain: -4,
    seconds: 0.5,
    priority: 1,
    voices: 2,
    pitch: 1,
    gap: 120,
    write({ hiss, tone }) {
      [0, 0.09, 0.18].forEach((from) => hiss(5200, 0.07, 0.16, 7400, from));
      tone('triangle', 1180, 1760, 0.24, 0.1, 0.2);
    },
  },
  /** A load that falls into a box of wood, and a wheel without oil. */
  barrow: {
    ...COMMON,
    takes: 1,
    gain: -4,
    seconds: 0.55,
    priority: 1,
    voices: 2,
    pitch: 1,
    gap: 120,
    write({ knock, tone }) {
      [240, 190, 290].forEach((f, i) => knock(f, 0.3 - i * 0.06, i * 0.07));
      tone('triangle', 1250, 1540, 0.1, 0.05, 0.26);
      tone('triangle', 1480, 1190, 0.12, 0.05, 0.4);
    },
  },
  /** A bramble that grows around what somebody has watered. */
  thorns: {
    ...COMMON,
    takes: 2,
    gain: -6,
    seconds: 0.36,
    priority: 0,
    voices: 2,
    pitch: 1.2,
    gap: 120,
    write({ knock, hiss }) {
      hiss(900, 0.28, 0.1, 1900);
      [620, 880, 760, 1040].forEach((f, i) => knock(f, 0.1, i * 0.07));
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
