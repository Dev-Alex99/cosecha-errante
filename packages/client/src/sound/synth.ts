import type { Sound, SoundName } from './sounds.ts';

// The sounds the game makes by itself, with nothing to download. A recorded one with the same name takes its place.

export const SAMPLE_RATE = 48_000;
/** The file the recorded ones would come in. */
export const SYNTH = 'synth';
/** And the one of those that are only heard until the recorded one arrives. */
export const STAND_IN = 'stand-in';

/** Tools to write a sound. `delay`, in seconds, from when the sound starts. */
interface Pen {
  tone: (type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay?: number) => void;
  hiss: (frequency: number, seconds: number, volume: number, to?: number) => void;
}

interface Recipe extends Omit<Sound, 'pack' | 'takes'> {
  /** With it, each one is as loud as before there was a mix. */
  gain: number;
  /** How long it lasts, and how many different ones there are. */
  seconds: number;
  takes: number;
  write: (pen: Pen) => void;
}

/** What most of them are like. */
const COMMON = {
  group: 'effects',
  takes: 3,
  priority: 3,
  voices: 2,
  pitch: 0.6,
  gap: 80,
  distance: { full: 60, half: 130 },
  ducks: null,
} as const satisfies Partial<Recipe>;
/** Little melodies: out of tune they would sound wrong. */
const MELODY = { ...COMMON, takes: 1, pitch: 0 } as const;
const EVERYWHERE = { group: 'warnings', priority: 5, distance: null, ducks: 'hard' } as const;

const awaken: Recipe = {
  ...COMMON,
  group: 'warnings',
  gain: -4,
  seconds: 0.45,
  priority: 4,
  gap: 150,
  distance: { full: 120, half: 200 },
  ducks: 'soft',
  write({ tone, hiss }) {
    tone('sawtooth', 90, 240, 0.45, 0.35);
    hiss(700, 0.35, 0.5, 200);
  },
};

type Sounds = Partial<Record<SoundName, Sound>>;

export const RECIPES: Readonly<Partial<Record<SoundName, Recipe>>> = {
  shoot: {
    ...COMMON,
    gain: 1,
    seconds: 0.06,
    priority: 2,
    voices: 3,
    gap: 45,
    write({ tone, hiss }) {
      hiss(1800, 0.06, 0.25);
      tone('square', 520, 240, 0.05, 0.08);
    },
  },
  burst: {
    ...COMMON,
    gain: -4.5,
    seconds: 0.125,
    voices: 3,
    write({ tone }) {
      for (let i = 0; i < 4; i++) tone('square', 700 - i * 60, 300, 0.05, 0.12, i * 0.025);
    },
  },
  flame: { ...COMMON, gain: -3.5, seconds: 0.4, ducks: 'soft', write: ({ hiss }) => hiss(500, 0.4, 0.9, 1800) },
  boom: {
    ...COMMON,
    gain: -5,
    seconds: 0.45,
    priority: 4,
    ducks: 'hard',
    write({ tone, hiss }) {
      hiss(300, 0.45, 1.3, 60);
      tone('sine', 150, 35, 0.4, 1);
    },
  },
  hit: {
    ...COMMON,
    gain: 0.5,
    seconds: 0.06,
    priority: 1,
    voices: 4,
    pitch: 1.2,
    gap: 45,
    write: ({ tone }) => tone('triangle', 320, 140, 0.06, 0.3),
  },
  hitPlant: {
    ...COMMON,
    gain: 0.5,
    seconds: 0.08,
    priority: 1,
    voices: 4,
    pitch: 1.2,
    gap: 45,
    write({ tone, hiss }) {
      tone('triangle', 200, 90, 0.08, 0.3);
      hiss(1400, 0.05, 0.15);
    },
  },
  /** A blow that does nothing: high and dry. */
  bounce: {
    ...COMMON,
    gain: 0,
    seconds: 0.05,
    priority: 1,
    voices: 3,
    pitch: 1,
    gap: 60,
    write({ tone }) {
      tone('square', 1500, 1100, 0.03, 0.08);
      tone('triangle', 760, 620, 0.05, 0.25);
    },
  },
  burn: {
    ...COMMON,
    gain: -6,
    seconds: 0.3,
    priority: 1,
    voices: 3,
    pitch: 1.5,
    write({ hiss }) {
      hiss(900, 0.3, 0.4, 2600);
    },
  },
  kill: {
    ...COMMON,
    gain: -2.5,
    seconds: 0.16,
    priority: 2,
    voices: 3,
    pitch: 1,
    gap: 60,
    write({ tone, hiss }) {
      tone('square', 260, 60, 0.16, 0.2);
      hiss(900, 0.1, 0.3);
    },
  },
  nestBreak: {
    ...COMMON,
    gain: -3.5,
    seconds: 0.4,
    priority: 4,
    gap: 100,
    ducks: 'soft',
    write({ tone, hiss }) {
      hiss(420, 0.3, 0.9, 120);
      tone('square', 190, 55, 0.16, 0.25);
      tone('sawtooth', 520, 900, 0.25, 0.1, 0.14);
    },
  },
  plant: { ...COMMON, gain: -0.5, seconds: 0.09, priority: 2, write: ({ tone }) => tone('sine', 220, 330, 0.09, 0.4) },
  water: {
    ...COMMON,
    gain: -2,
    seconds: 0.18,
    priority: 2,
    write({ tone, hiss }) {
      hiss(2600, 0.18, 0.3, 1200);
      tone('sine', 700, 1000, 0.08, 0.12);
    },
  },
  harvest: {
    ...MELODY,
    gain: -4,
    seconds: 0.22,
    priority: 2,
    write: ({ tone }) => [523, 659, 784].forEach((f, i) => tone('triangle', f, f, 0.12, 0.3, i * 0.05)),
  },
  pickup: {
    ...COMMON,
    gain: 0,
    seconds: 0.07,
    priority: 2,
    gap: 50,
    write: ({ tone }) => tone('triangle', 880, 1320, 0.07, 0.2),
  },
  feed: {
    ...COMMON,
    gain: -4,
    seconds: 0.35,
    voices: 1,
    gap: 120,
    ducks: 'soft',
    write({ tone, hiss }) {
      tone('sine', 110, 70, 0.35, 0.8);
      hiss(400, 0.15, 0.4, 200);
    },
  },
  awakenCorn: awaken,
  awakenChili: awaken,
  awakenPumpkin: awaken,
  hurt: {
    ...COMMON,
    gain: -3,
    seconds: 0.18,
    priority: 4,
    gap: 120,
    ducks: 'soft',
    write({ tone, hiss }) {
      tone('sawtooth', 240, 80, 0.18, 0.35);
      hiss(500, 0.1, 0.4);
    },
  },
  down: {
    ...COMMON,
    gain: -4.5,
    seconds: 0.7,
    priority: 5,
    gap: 300,
    ducks: 'hard',
    write: ({ tone }) => tone('sawtooth', 300, 50, 0.7, 0.35),
  },
  revive: {
    ...MELODY,
    gain: -3.5,
    seconds: 0.38,
    priority: 4,
    voices: 1,
    gap: 300,
    write: ({ tone }) => [392, 523, 784].forEach((f, i) => tone('triangle', f, f, 0.2, 0.3, i * 0.09)),
  },
  heart: {
    ...COMMON,
    ...EVERYWHERE,
    gain: -3.5,
    seconds: 0.25,
    gap: 250,
    write: ({ tone }) => tone('sine', 80, 45, 0.25, 0.9),
  },
  slam: {
    ...COMMON,
    gain: -4.5,
    seconds: 0.35,
    priority: 4,
    gap: 100,
    ducks: 'hard',
    write({ tone, hiss }) {
      tone('sine', 110, 30, 0.35, 1);
      hiss(200, 0.25, 0.9, 60);
    },
  },
  eaten: { ...COMMON, gain: -2, seconds: 0.2, gap: 100, write: ({ hiss }) => hiss(1500, 0.2, 0.5, 500) },
  dash: { ...COMMON, gain: -3, seconds: 0.14, voices: 3, write: ({ hiss }) => hiss(900, 0.14, 0.35, 2400) },
  night: {
    ...MELODY,
    ...EVERYWHERE,
    gain: -2.5,
    seconds: 1.7,
    voices: 1,
    write({ tone }) {
      tone('sawtooth', 98, 92, 1.5, 0.22);
      tone('sawtooth', 147, 138, 1.5, 0.16, 0.2);
    },
  },
  dawn: {
    ...MELODY,
    ...EVERYWHERE,
    gain: -2.5,
    seconds: 0.89,
    voices: 1,
    write: ({ tone }) => [392, 494, 587, 784].forEach((f, i) => tone('triangle', f, f, 0.5, 0.22, i * 0.13)),
  },
};

/** Between one and the next, so that none is heard at the end of another. */
const SILENCE = 0.02;
/** Each take of the same one is this much higher or lower than the one before, as well as with another noise. */
const TUNES = [1, 0.96, 1.04];

/** Where each one goes in the only file with all of `names`, as if it had been downloaded. */
export function plan(names: readonly SoundName[], pack: string): { sounds: Sounds; seconds: number } {
  const sounds: Sounds = {};
  let seconds = 0;
  for (const name of names) {
    const recipe = RECIPES[name];
    if (!recipe) continue;
    const { seconds: long, takes, write: _, ...sound } = recipe;
    sounds[name] = {
      ...sound,
      pack,
      takes: Array.from({ length: takes }, () => {
        const from = seconds;
        seconds += long + SILENCE;
        return [from, long] as const;
      }),
    };
  }
  return { sounds, seconds };
}

/** Needs no permission from the browser: nothing is heard yet. */
export async function synthesize(names: readonly SoundName[]): Promise<AudioBuffer> {
  const { sounds, seconds } = plan(names, SYNTH);
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const noise = ctx.createBuffer(1, SAMPLE_RATE / 2, SAMPLE_RATE);
  const wave = noise.getChannelData(0);
  // Not Math.random: whether there is sound must not change what is seen.
  let seed = 7;
  for (let i = 0; i < wave.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    wave[i] = seed / 2 ** 31 - 1;
  }

  const fade = (volume: number, at: number, long: number): GainNode => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + long);
    gain.connect(ctx.destination);
    return gain;
  };
  const penAt = (start: number, take: number): Pen => ({
    tone(type, from, to, long, volume, delay = 0) {
      const at = start + delay,
        tune = TUNES[take],
        o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from * tune, at);
      o.frequency.exponentialRampToValueAtTime(to * tune, at + long);
      o.connect(fade(volume, at, long));
      o.start(at);
      o.stop(at + long);
    },
    hiss(frequency, long, volume, to = frequency) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      filter.frequency.setValueAtTime(frequency, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + long);
      source.connect(filter).connect(fade(volume, start, long));
      source.start(start, take * 0.015, long);
    },
  });
  for (const [name, { takes }] of Object.entries(sounds))
    takes.forEach(([from], take) => RECIPES[name as SoundName]!.write(penAt(from, take)));
  return ctx.startRendering();
}
