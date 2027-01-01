import { OF_THE_GUESTS } from './guests.ts';
import { MADE_OF_STONE } from './mountain.ts';
import { OF_CRAFTS } from './crafts.ts';
import { OF_SHELL } from './shell.ts';
import { OF_TWILIGHT } from './twilight.ts';
import { OF_WAKING } from './waking.ts';
import { MADE_OF_WOOD } from './wood.ts';
import { COMMON, EVERYWHERE, MELODY, type Pen, type Recipe, type Recipes } from './recipe.ts';
import type { Sound, SoundName } from './sounds.ts';

// The sounds the game makes by itself, with nothing to download. A recorded one with the same name takes its place.

export const SAMPLE_RATE = 48_000;
/** The file the recorded ones would come in. */
export const SYNTH = 'synth';
/** And the one of those that are only heard until the recorded one arrives. */
export const STAND_IN = 'stand-in';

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

/** All but those of a boss, which come apart (parts/boss.ts). */
export const RECIPES: Recipes = {
  ...MADE_OF_WOOD,
  ...MADE_OF_STONE,
  ...OF_WAKING,
  ...OF_SHELL,
  ...OF_CRAFTS,
  ...OF_TWILIGHT,
  ...OF_THE_GUESTS,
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
export function plan(
  names: readonly SoundName[],
  pack: string,
  recipes = RECIPES,
): { sounds: Sounds; seconds: number } {
  const sounds: Sounds = {};
  let seconds = 0;
  for (const name of names) {
    const recipe = recipes[name];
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

/** In seconds. No hiss lasts longer. */
const NOISE = 1;

/** Not Math.random: whether there is sound must not change what is seen. */
function hissing(): AudioBuffer {
  const noise = new AudioBuffer({ length: SAMPLE_RATE * NOISE, sampleRate: SAMPLE_RATE });
  const wave = noise.getChannelData(0);
  let seed = 7;
  for (let i = 0; i < wave.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    wave[i] = seed / 2 ** 31 - 1;
  }
  return noise;
}

/** What writes a take of a sound in `ctx`, from its start on. */
function penOf(ctx: BaseAudioContext, noise: AudioBuffer, take: number): Pen {
  const fade = (volume: number, at: number, long: number): GainNode => {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + long);
    gain.connect(ctx.destination);
    return gain;
  };
  const tone: Pen['tone'] = (type, from, to, long, volume, at = 0) => {
    const tune = TUNES[take],
      o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from * tune, at);
    o.frequency.exponentialRampToValueAtTime(to * tune, at + long);
    o.connect(fade(volume, at, long));
    o.start(at);
    o.stop(at + long);
  };
  return {
    tone,
    hiss(frequency, long, volume, to = frequency, at = 0) {
      const source = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter();
      source.buffer = noise;
      filter.type = 'bandpass';
      filter.Q.value = 0.8;
      filter.frequency.setValueAtTime(frequency, at);
      filter.frequency.exponentialRampToValueAtTime(to, at + long);
      source.connect(filter).connect(fade(volume, at, long));
      source.start(at, take * 0.015, long);
    },
    // The high part of a string dies first.
    pluck(frequency, long, volume, delay) {
      tone('triangle', frequency, frequency, long, volume, delay);
      tone('sine', frequency * 2, frequency * 2, long * 0.6, volume * 0.45, delay);
      tone('sine', frequency * 3.01, frequency * 3.01, long * 0.3, volume * 0.3, delay);
    },
    // The parts of a piece of wood do not keep a tune with each other.
    knock(frequency, volume, delay) {
      tone('sine', frequency, frequency * 0.85, 0.07, volume, delay);
      tone('sine', frequency * 2.76, frequency * 2.6, 0.03, volume * 0.5, delay);
    },
  };
}

/**
 * Needs no permission from the browser: nothing is heard yet. Each take is made on its own and then put in its place.
 * All in one, every oscillator went on working for as long as the whole file lasts, and opening the game took 0.8 s more.
 */
export async function synthesize(names: readonly SoundName[], recipes = RECIPES): Promise<AudioBuffer> {
  const { sounds, seconds } = plan(names, SYNTH, recipes);
  const file = new AudioBuffer({ length: Math.ceil(seconds * SAMPLE_RATE), sampleRate: SAMPLE_RATE });
  const noise = hissing();
  const make = async (name: string, take: number, from: number, long: number): Promise<void> => {
    const ctx = new OfflineAudioContext(1, Math.ceil(long * SAMPLE_RATE), SAMPLE_RATE);
    recipes[name as SoundName]!.write(penOf(ctx, noise, take));
    const made = await ctx.startRendering();
    file.copyToChannel(made.getChannelData(0), 0, Math.round(from * SAMPLE_RATE));
  };
  // One sound after another: together they would take every core while the game opens. Its takes, at once: each wait is for
  // the page to have a moment, and a busy one takes long to have it.
  for (const [name, { takes }] of Object.entries(sounds))
    await Promise.all(takes.map(([from, long], take) => make(name, take, from, long)));
  return file;
}
