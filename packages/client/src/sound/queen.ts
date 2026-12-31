import type { Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// The Queen of the nest: a shell that clicks, paper that tears and a throat of two strings that are never in tune. Her
// times are those of her clips.

/** Nothing here comes from the rest of the sounds, which arrive on their own: one more file would be shared by both. */
const HERS = {
  group: 'effects',
  takes: 1,
  voices: 1,
  pitch: 0.3,
  gap: 80,
  distance: { full: 220, half: 260 },
  ducks: null,
} as const;
/** Two notes that beat against each other. */
const throat = (
  { tone }: Pick<Parameters<Recipe['write']>[0], 'tone'>,
  [from, to]: readonly [number, number],
  seconds: number,
  volume: number,
  at = 0,
): void => {
  tone('sawtooth', from, to, seconds, volume, at);
  tone('sawtooth', from * 1.07, to * 1.045, seconds * 0.94, volume * 0.75, at + 0.02);
  tone('triangle', from / 2, to / 2, seconds, volume * 1.1, at);
};

export const OF_THE_QUEEN = {
  /** A blade on the edge, the other, what weighs so much coming up between them, the ground when it falls, and her scream. */
  queenClimb: {
    ...HERS,
    gain: 0,
    seconds: 3.3,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      const { tone, hiss, knock } = pen;
      // What scratches the shell from below.
      hiss(300, 0.5, 0.4, 620);
      for (const at of [0.1, 0.37]) {
        knock(410, 0.55, at);
        knock(980, 0.25, at + 0.02);
        hiss(700, 0.25, 0.45, 260, at);
      }
      [0.7, 0.94, 1.1, 1.52, 1.72, 1.86].forEach((at, i) => {
        knock(300 + ((i * 173) % 260), 0.22, at);
        hiss(420 + i * 60, 0.22, 0.3, 900, at);
      });
      tone('triangle', 62, 118, 1.3, 0.35, 0.65);
      tone('sine', 104, 34, 0.45, 0.95, 2.13);
      hiss(300, 0.4, 0.8, 90, 2.13);
      hiss(1900, 0.35, 0.22, 700, 2.18);
      throat(pen, [560, 940], 0.22, 0.12, 2.4);
      throat(pen, [960, 610], 0.66, 0.17, 2.55);
      hiss(2600, 0.6, 0.22, 1500, 2.55);
    },
  },
  /** The weight, and the hem of paper that gets there later. */
  queenStep: {
    ...HERS,
    gain: -5,
    seconds: 0.3,
    takes: 2,
    priority: 2,
    gap: 200,
    distance: { full: 120, half: 160 },
    write({ tone, hiss, knock }) {
      tone('sine', 92, 40, 0.2, 0.7);
      knock(340, 0.2);
      knock(270, 0.16, 0.06);
      hiss(1700, 0.2, 0.18, 800, 0.08);
    },
  },
  /** Her jaws shut five times, and each time something gives. */
  queenEat: {
    ...HERS,
    gain: -1,
    seconds: 2.4,
    priority: 4,
    write({ tone, hiss, knock }) {
      hiss(500, 0.4, 0.3, 1500);
      for (let i = 0; i < 5; i++) {
        const at = 0.52 + i * 0.4;
        knock(560 - i * 22, 0.42, at);
        knock(760 - i * 30, 0.3, at + 0.035);
        hiss(1500, 0.14, 0.4, 620, at + 0.08);
        tone('triangle', 170, 118, 0.13, 0.25, at + 0.05);
      }
    },
  },
  /** It goes down, and the mouths of her gown light up one after another. */
  queenSwallow: {
    ...HERS,
    gain: -1,
    seconds: 0.7,
    priority: 4,
    write({ tone, hiss, pluck }) {
      tone('sine', 300, 92, 0.24, 0.6);
      hiss(700, 0.16, 0.25, 240, 0.02);
      [349, 370, 523, 554, 740].forEach((f, i) => pluck(f, 0.26, 0.16, 0.13 + i * 0.08));
    },
  },
  /** She lets go: a shriek cut short, and a gown that totters. */
  queenReel: {
    ...HERS,
    gain: 0,
    seconds: 1,
    priority: 4,
    ducks: 'soft',
    write(pen) {
      const { hiss, knock, tone } = pen;
      throat(pen, [1080, 420], 0.32, 0.17);
      hiss(2100, 0.22, 0.4, 700);
      [0.34, 0.52, 0.67, 0.8, 0.9].forEach((at, i) => {
        knock(440 - i * 45, 0.3 - i * 0.04, at);
        hiss(900, 0.1, 0.16, 500, at);
      });
      tone('sine', 120, 52, 0.4, 0.4, 0.3);
    },
  },
  /**
   * The gown fills with air and all of her clicks, faster and higher, until the blow. The others that warn are a voice:
   * this is a crowd inside a drum.
   */
  queenWarn: {
    ...HERS,
    group: 'warnings',
    gain: 0,
    seconds: 1,
    pitch: 0,
    priority: 5,
    gap: 150,
    distance: { full: 160, half: 200 },
    ducks: 'hard',
    write({ tone, hiss, knock }) {
      knock(620, 0.5);
      let at = 0.05;
      for (let i = 0; at < 0.93; i++) {
        knock(620 + i * 46, 0.2 + at * 0.3, at);
        at += 0.125 - at * 0.09;
      }
      for (let i = 0; i < 5; i++)
        tone('sawtooth', 466 * 1.122 ** i, 494 * 1.122 ** i, 0.24, 0.06 + i * 0.022, i * 0.19);
      hiss(700, 0.5, 0.2, 1400);
      hiss(1300, 0.5, 0.4, 3200, 0.48);
    },
  },
  /** Two blades of bone go in at once, and the ground opens. */
  queenSlam: {
    ...HERS,
    gain: -3.5,
    seconds: 0.85,
    priority: 5,
    ducks: 'hard',
    write({ tone, hiss, knock }) {
      tone('sine', 124, 27, 0.7, 1);
      hiss(240, 0.5, 1.1, 60);
      for (const at of [0, 0.03]) {
        knock(520, 0.6, at);
        knock(1240, 0.35, at);
      }
      hiss(3000, 0.12, 0.35, 1200);
      [0.2, 0.31, 0.38, 0.5, 0.62].forEach((at, i) => knock(260 + ((i * 97) % 180), 0.24 - i * 0.03, at));
    },
  },
  /** She opens her jaws over the heart: for everybody. */
  queenGape: {
    ...HERS,
    group: 'warnings',
    gain: 3.5,
    seconds: 0.8,
    priority: 5,
    distance: { full: 260, half: 300 },
    ducks: 'soft',
    write(pen) {
      const { knock, hiss } = pen;
      knock(480, 0.45);
      throat(pen, [470, 760], 0.42, 0.14, 0.02);
      hiss(900, 0.6, 0.3, 2600, 0.15);
      [0.46, 0.55, 0.62, 0.68, 0.73].forEach((at, i) => knock(700 + i * 90, 0.3, at));
    },
  },
  /** A shout, and what she drags with her when she goes. */
  queenDive: {
    ...HERS,
    gain: -1,
    seconds: 1.2,
    priority: 4,
    ducks: 'soft',
    write(pen) {
      const { tone, hiss, knock } = pen;
      throat(pen, [820, 520], 0.34, 0.15);
      knock(420, 0.5, 0.2);
      knock(390, 0.5, 0.23);
      hiss(1100, 0.7, 0.6, 180, 0.38);
      tone('sine', 130, 36, 0.7, 0.6, 0.4);
      [0.5, 0.62, 0.7, 0.86, 0.98, 1.08].forEach((at, i) => knock(420 - i * 38, 0.26 - i * 0.03, at));
    },
  },
  /** The last blow, the light that breaks her open for a second, and the gown in pieces that fall like leaves. */
  queenDeath: {
    ...HERS,
    gain: -2.5,
    seconds: 2.7,
    priority: 5,
    pitch: 0,
    distance: null,
    ducks: 'hard',
    write(pen) {
      const { tone, hiss, knock, pluck } = pen;
      knock(300, 0.7);
      tone('sine', 140, 40, 0.4, 0.8);
      throat(pen, [520, 300], 0.4, 0.13, 0.05);
      let at = 0.45;
      for (let i = 0; at < 1.1; i++) {
        knock(700 + ((i * 263) % 900), 0.14 + (at - 0.45) * 0.4, at);
        at += 0.09 - (at - 0.45) * 0.08;
      }
      throat(pen, [500, 1250], 0.66, 0.17, 0.47);
      hiss(900, 0.62, 0.4, 3600, 0.5);
      tone('sine', 165, 28, 0.9, 1, 1.13);
      hiss(420, 0.8, 1.3, 70, 1.13);
      hiss(3400, 0.5, 0.4, 900, 1.13);
      [1.36, 1.5, 1.66, 1.8, 2, 2.24].forEach((when, i) => hiss(2300 - i * 210, 0.2, 0.18, 1300 - i * 90, when));
      // The first light of the day, in the key of what comes.
      [293.7, 440, 587.3].forEach((f, i) => pluck(f, 0.9, 0.12, 1.7 + i * 0.16));
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
