import type { Sound, SoundName } from './sounds.ts';

// What a sound made by the game is written with.

/** Tools to write a sound. `delay`, in seconds, from when the sound starts. */
export interface Pen {
  tone: (type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay?: number) => void;
  hiss: (frequency: number, seconds: number, volume: number, to?: number, delay?: number) => void;
  /** A string that is plucked. */
  pluck: (frequency: number, seconds: number, volume: number, delay?: number) => void;
  /** A blow on wood, on bone or on a shell: the higher, the smaller. */
  knock: (frequency: number, volume: number, delay?: number) => void;
}

export interface Recipe extends Omit<Sound, 'pack' | 'takes'> {
  /** With it, each one is as loud as before there was a mix. */
  gain: number;
  /** How long it lasts, and how many different ones there are. */
  seconds: number;
  takes: 1 | 2 | 3;
  write: (pen: Pen) => void;
}

export type Recipes = Readonly<Partial<Record<SoundName, Recipe>>>;

/** What most of them are like. */
export const COMMON = {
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
export const MELODY = { ...COMMON, takes: 1, pitch: 0 } as const;
export const EVERYWHERE = { group: 'warnings', priority: 5, distance: null, ducks: 'hard' } as const;
