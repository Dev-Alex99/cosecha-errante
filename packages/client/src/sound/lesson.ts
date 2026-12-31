import { MELODY, type Recipes } from './recipe.ts';

// The beast talks to whoever plays for the first time. It has no words: a low hum from inside its shell, which goes up
// when it asks, falls twice when it warns and rocks when it gives thanks. See docs/SONIDO.md.

const [D4, F5S, A5] = [293.7, 740, 880];
const SAID = { ...MELODY, group: 'interface', distance: null, voices: 1, gap: 500, priority: 2 } as const;

export const OF_THE_GUIDE = {
  /** A question: short, and then higher. The octave over it is for small speakers. */
  lessonAsk: {
    ...SAID,
    gain: -2,
    seconds: 0.65,
    write({ tone, hiss, knock }) {
      knock(180, 0.2);
      tone('triangle', 82, 92, 0.2, 0.55);
      tone('triangle', 98, 147, 0.34, 0.6, 0.2);
      tone('sine', 196, D4, 0.34, 0.24, 0.2);
      hiss(300, 0.5, 0.14, 420);
    },
  },
  /** Take care: two that fall, and closer to each other. */
  lessonWarn: {
    ...SAID,
    gain: -2,
    seconds: 0.6,
    priority: 3,
    write({ tone, hiss, knock }) {
      for (const at of [0, 0.22]) {
        knock(150, 0.3, at);
        tone('triangle', 124, 73, 0.24, 0.65, at);
        tone('sine', 247, 147, 0.2, 0.26, at);
      }
      hiss(240, 0.45, 0.2, 150);
    },
  },
  /** A bud that opens, once each time. */
  lessonBud: {
    ...SAID,
    gain: -8,
    seconds: 0.5,
    gap: 120,
    write({ pluck, hiss }) {
      pluck(F5S, 0.35, 0.35);
      pluck(A5, 0.4, 0.3, 0.07);
      hiss(2600, 0.14, 0.05, 5000, 0.04);
    },
  },
  /** It purrs, and bows. */
  lessonThanks: {
    ...SAID,
    gain: -2,
    seconds: 1.1,
    priority: 3,
    write({ tone, hiss, pluck }) {
      [0, 0.12, 0.24, 0.36, 0.48].forEach((at, i) => {
        const note = [98, 110, 123, 110, 98][i];
        tone('triangle', note, note * 0.92, 0.15, 0.5, at);
        tone('sine', note * 2, note * 1.9, 0.13, 0.2, at);
        hiss(320, 0.08, 0.12, 240, at);
      });
      tone('triangle', 74, 73.4, 0.4, 0.5, 0.62);
      pluck(D4, 0.6, 0.2, 0.62);
    },
  },
} satisfies Recipes;
