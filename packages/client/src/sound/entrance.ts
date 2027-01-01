import type { Pen, Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// The hill that gets up: earth, roots and a weight that is felt before it is heard. What is under 45 Hz only sounds in
// large speakers, so every blow also has the voices over it.

const ITS = {
  group: 'effects',
  takes: 1,
  priority: 5,
  voices: 1,
  pitch: 0,
  gap: 80,
  distance: null,
  ducks: null,
} as const;

/** Something as heavy as a hill gets to the ground. */
const weight = ({ tone, hiss, knock }: Pen, volume: number, seconds: number, at = 0): void => {
  tone('sine', 64, 28, seconds, volume, at);
  tone('triangle', 128, 41, seconds * 0.5, volume * 0.5, at);
  hiss(170, Math.min(1, seconds * 0.7), volume * 0.9, 48, at);
  knock(105, volume * 0.7, at);
};
/** Roots that give way, one after another. */
const snaps = ({ knock, hiss }: Pen, count: number, from: number, to: number, volume: number): void => {
  for (let i = 0; i < count; i++) {
    const at = from + ((to - from) * (i + ((i * 7) % 5) / 6)) / count;
    knock(210 + ((i * 173) % 340), volume * (0.6 + ((i * 3) % 5) / 10), at);
    if (i % 2) hiss(1300 + ((i * 419) % 800), 0.05, volume * 0.5, 500, at);
  }
};
/** Earth that runs down. No hiss lasts more than a second. */
const slides = ({ hiss }: Pen, from: number, to: number, volume: number): void => {
  for (let at = from; at < to; at += 0.45) hiss(620 - (at - from) * 70, 0.9, volume, 190, at);
};

/** What is also heard when a journey ends. */
export const OF_THE_HILL = {
  /** Its heart, under everything. */
  hillBeats: {
    ...ITS,
    gain: -1.5,
    seconds: 0.95,
    ducks: 'hard',
    write({ tone }) {
      for (const [at, volume] of [
        [0, 0.95],
        [0.27, 0.6],
      ]) {
        tone('sine', 58, 33, 0.55, volume, at);
        tone('triangle', 116, 66, 0.2, volume * 0.35, at);
      }
    },
  },
  /** All the birds at once. */
  hillBirds: {
    ...ITS,
    gain: 3,
    seconds: 1.3,
    priority: 4,
    write({ hiss, tone }) {
      for (let i = 0; i < 22; i++) hiss(1500 + ((i * 397) % 900), 0.05, 0.42 * (1 - i / 30), 700, i * 0.052);
      for (let i = 0; i < 5; i++) tone('sine', 2300 + ((i * 311) % 700), 3100, 0.07, 0.09, 0.05 + i * 0.13);
    },
  },
  /** The first leg on the ground. */
  hillLands: { ...ITS, gain: -4, seconds: 1.9, ducks: 'hard', write: (pen) => weight(pen, 1, 1.8) },
  /** All of it goes up, and what it had on it comes down. */
  hillRises: {
    ...ITS,
    gain: -3,
    seconds: 2.9,
    ducks: 'hard',
    write(pen) {
      slides(pen, 0, 2, 0.5);
      snaps(pen, 13, 0.1, 2.2, 0.32);
      pen.tone('triangle', 33, 55, 2.6, 0.55);
      pen.tone('sawtooth', 44, 73, 2.2, 0.1, 0.2);
    },
  },
  /** Each step of its walk. */
  hillTreads: { ...ITS, gain: -5, seconds: 0.8, voices: 2, write: (pen) => weight(pen, 0.8, 0.75) },
} as const satisfies Partial<Record<SoundName, Recipe>>;

export const OF_THE_ENTRANCE = {
  /** A lid that has been a stone for too long, and the breath that comes after. */
  hillOpens: {
    ...ITS,
    gain: -2,
    seconds: 1.3,
    write({ hiss, knock, tone }) {
      for (let i = 0; i < 9; i++) knock(420 + ((i * 131) % 160), 0.24, i * 0.035);
      hiss(900, 0.35, 0.3, 300);
      tone('sine', 55, 49, 1, 0.5, 0.25);
      hiss(240, 0.9, 0.35, 420, 0.35);
    },
  },
  /** The ground that does not give yet. It stops just before the leg comes out: what comes next needs that silence. */
  hillStrains: {
    ...ITS,
    gain: -1,
    seconds: 0.52,
    ducks: 'hard',
    write(pen) {
      pen.tone('triangle', 37, 62, 0.5, 0.6);
      pen.tone('sawtooth', 49, 78, 0.45, 0.14);
      snaps(pen, 5, 0.05, 0.4, 0.3);
    },
  },
  hillBreaks: {
    ...ITS,
    gain: -1,
    seconds: 0.9,
    ducks: 'hard',
    write(pen) {
      snaps(pen, 7, 0, 0.24, 0.5);
      pen.hiss(520, 0.5, 0.9, 130);
      pen.tone('sine', 90, 42, 0.5, 0.6);
    },
  },
  /** It calls, after all that time. Two voices of the same throat, a fifth apart, that open and go down. */
  hillCalls: {
    ...ITS,
    gain: -1.5,
    seconds: 2.6,
    ducks: 'hard',
    write(pen) {
      const { tone, hiss } = pen;
      weight(pen, 0.5, 0.9);
      tone('sawtooth', 73, 55, 2.5, 0.3);
      tone('sawtooth', 110.5, 82, 2.2, 0.2, 0.06);
      tone('triangle', 147, 109, 2, 0.3, 0.1);
      tone('sine', 36.7, 28, 2.4, 0.7);
      hiss(330, 1, 0.4, 210, 0.05);
      hiss(260, 1, 0.22, 120, 0.9);
    },
  },
  /** Something that goes by right in front of whoever looks. */
  hillPasses: { ...ITS, gain: 4, seconds: 0.55, priority: 3, write: ({ hiss }) => hiss(180, 0.5, 0.8, 900) },
} as const satisfies Partial<Record<SoundName, Recipe>>;
