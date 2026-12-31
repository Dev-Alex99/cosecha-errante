// What is always heard in each biome, made by the game: a wave that repeats without a seam. It is worked out with the
// pictures of the biome, out of the thread of the game.

export const AIR_RATE = 24_000;
/** What it takes to repeat, and how long its end and its start are heard at once so that nobody notices. */
const SECONDS = 14,
  JOIN = 2;
/** Of the whole wave, as the effective value of a sample. The gain of each biome does the rest. */
const LEVEL = 0.05;

/** What each sample is worth, called in order. */
type Voice = (t: number) => number;
type Dice = () => number;

const TURN = Math.PI * 2;

/** Not Math.random: it is the same in every game, and what is seen does not depend on it. */
function diceOf(seed: number): Dice {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Lets through what is around a frequency: the higher `sharp`, the more it sounds like a note. */
function around(sharp: number): (x: number, frequency: number) => number {
  let low = 0,
    band = 0;
  return (x, frequency) => {
    const f = 2 * Math.sin((Math.PI * Math.min(frequency, AIR_RATE / 7)) / AIR_RATE);
    low += f * band;
    band += f * (x - low - band / sharp);
    return band;
  };
}

/** Goes up and down without repeating itself soon, from 0 to 1. Whole turns in `SECONDS` would be noticed. */
const swell =
  (seconds: number, phase: number): Voice =>
  (t) =>
    0.5 + 0.28 * Math.sin((TURN * t) / seconds + phase) + 0.22 * Math.sin((TURN * t) / (seconds * 0.37) + phase * 2.3);

/** Something short that happens now and then: `make` says how each one sounds from its start on, until it gives null. */
function now(dice: Dice, perSecond: number, make: () => (age: number) => number | null): Voice {
  const alive: { since: number; sound: (age: number) => number | null }[] = [];
  return (t) => {
    if (dice() < perSecond / AIR_RATE) alive.push({ since: t, sound: make() });
    let sum = 0;
    for (let i = alive.length - 1; i >= 0; i--) {
      const value = alive[i].sound(t - alive[i].since);
      if (value === null) alive.splice(i, 1);
      else sum += value;
    }
    return sum;
  };
}

/** A note that slides and dies, with no click at its start. */
const drop =
  (from: number, to: number, seconds: number, volume: number) =>
  (age: number): number | null => {
    if (age > seconds) return null;
    const part = age / seconds;
    const turns = from * age + ((to - from) * age * part) / 2;
    return Math.sin(TURN * turns) * volume * Math.min(1, age * 400) * (1 - part) ** 2;
  };

/** The air among the leaves and a stream close by. */
function leaves(dice: Dice): Voice {
  const wind = around(0.7),
    water = around(1.6),
    [gust, flow] = [swell(6.1, 0), swell(3.3, 2)];
  const drops = now(dice, 9, () => {
    const note = 700 + dice() * 1500;
    return drop(note, note * (1.2 + dice() * 0.5), 0.03 + dice() * 0.05, 0.05 + dice() * 0.09);
  });
  return (t) => {
    const noise = dice() * 2 - 1;
    return (
      wind(noise, 900 + 500 * gust(t)) * (0.05 + 0.2 * gust(t) ** 2) +
      water(noise, 1900 + 700 * flow(t)) * 0.07 +
      drops(t)
    );
  };
}

/** The ground that rumbles, the lava that boils and what crackles in it. */
function embers(dice: Dice): Voice {
  const deep = around(1.2),
    hot = around(0.8),
    [heave, breath] = [swell(7.3, 1), swell(4.1, 3)];
  const bubbles = now(dice, 2.2, () => {
    const note = 85 + dice() * 90;
    return drop(note, note * (1.6 + dice()), 0.09 + dice() * 0.14, 0.25 + dice() * 0.3);
  });
  const cracks = now(dice, 6, () => {
    const volume = 0.05 + dice() ** 3 * 0.35,
      seconds = 0.004 + dice() * 0.012;
    return (age) => (age > seconds ? null : (dice() * 2 - 1) * volume * (1 - age / seconds));
  });
  return (t) => {
    const noise = dice() * 2 - 1;
    return (
      deep(noise, 85 + 50 * heave(t)) * (0.5 + heave(t)) +
      hot(noise, 420 + 160 * breath(t)) * 0.05 * breath(t) +
      bubbles(t) +
      cracks(t)
    );
  };
}

/** Wind over the snow, that whistles when it blows harder, and ice that rings far away. */
function wind(dice: Dice): Voice {
  const body = around(1),
    whistle = around(14),
    dust = around(0.6),
    [gust, turn] = [swell(6.7, 4), swell(4.7, 1)];
  const chimes = now(dice, 0.55, () => {
    const note = 1900 + Math.floor(dice() * 5) * 330;
    return drop(note, note, 0.5 + dice() * 0.5, 0.02 + dice() * 0.025);
  });
  return (t) => {
    const noise = dice() * 2 - 1,
      blows = gust(t);
    return (
      body(noise, 260 + 220 * blows) * (0.1 + 0.4 * blows ** 2) +
      whistle(noise, 480 + 260 * turn(t)) * 0.035 * blows ** 2 +
      dust(noise, 3000) * 0.05 * blows ** 3 +
      chimes(t)
    );
  };
}

export const AIRS = { leaves, embers, wind };
export type AirName = keyof typeof AIRS;
/** What each one takes in memory. */
export const AIR_BYTES = SECONDS * AIR_RATE * Float32Array.BYTES_PER_ELEMENT;

export function airOf(name: AirName): Float32Array<ArrayBuffer> {
  const voice = AIRS[name](diceOf(7));
  const [length, join] = [SECONDS * AIR_RATE, JOIN * AIR_RATE];
  const wave = new Float32Array(length);
  for (let i = 0; i < length + join; i++) {
    const value = voice(i / AIR_RATE);
    if (i < length) wave[i] = value;
    // What would come after the end is heard over the start, one going out as the other comes in.
    else {
      const part = (i - length) / join;
      wave[i - length] = wave[i - length] * Math.sqrt(part) + value * Math.sqrt(1 - part);
    }
  }
  let energy = 0;
  for (const x of wave) energy += x * x;
  const scale = LEVEL / Math.sqrt(energy / length);
  for (let i = 0; i < length; i++) wave[i] *= scale;
  return wave;
}

/** One ready to be heard. There is only one copy of it, however many times the beast comes back. */
export interface Ambience {
  name: AirName;
  buffer: AudioBuffer;
  /** In dB, over its level. */
  gain: number;
  /** The recorded ambiences go on under it: the birds of the meadow by day and its crickets at night. */
  meadow: boolean;
}

export function bufferOf(wave: Float32Array<ArrayBuffer>): AudioBuffer {
  const buffer = new AudioBuffer({ length: wave.length, sampleRate: AIR_RATE });
  buffer.copyToChannel(wave, 0);
  return buffer;
}
