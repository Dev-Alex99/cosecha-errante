import type { Pen, Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// The White Hunger: glass that sings, ice that gives under a hoof and a wind with a throat in it. When it can be hurt, a
// lyre: what it has in its belly is a summer. Its times are those of its states.

/** Nothing here comes from the rest of the sounds, which arrive on their own: one more file would be shared by both. */
const ITS = {
  group: 'effects',
  takes: 1,
  voices: 1,
  pitch: 0.3,
  gap: 80,
  distance: { full: 220, half: 260 },
  ducks: null,
} as const;
/** What says that a blow comes: it lasts as long as its state. */
const WARNS = { ...ITS, group: 'warnings', pitch: 0, priority: 5, gap: 150, ducks: 'hard' } as const;
/** The same against the heart or the farm, for everybody. */
const FOR_ALL = { ...WARNS, distance: { full: 260, half: 300 }, ducks: 'soft' } as const;

/** One of its tines, struck: two voices so close that they beat against each other, and a third one that goes out first. */
const glass = ({ tone, knock }: Pen, note: number, seconds: number, volume: number, at = 0): void => {
  knock(note * 1.9, volume * 0.5, at);
  tone('sine', note, note, seconds, volume, at);
  tone('sine', note * 1.007, note * 1.007, seconds * 0.9, volume * 0.6, at);
  tone('sine', note * 2.41, note * 2.4, seconds * 0.4, volume * 0.42, at);
};
/** Ice that gives: short, dry, and each time from a smaller piece. */
const cracks = ({ hiss, knock }: Pen, count: number, from: number, to: number, volume: number): void => {
  for (let i = 0; i < count; i++) {
    const at = from + ((to - from) * (i + ((i * 7) % 5) / 6)) / count;
    if (i % 2) hiss(3200 + ((i * 677) % 2600), 0.035, volume, 2200, at);
    else knock(1300 + ((i * 419) % 1500), volume * 0.9, at);
  }
};
/** A wind with a voice in it: both go to the same place, and the voice never gets there in tune. */
const howl = (
  { tone, hiss }: Pen,
  [from, to]: readonly [number, number],
  seconds: number,
  volume: number,
  at = 0,
): void => {
  hiss(from * 2.2, seconds, volume, to * 2.2, at);
  tone('triangle', from, to, seconds, volume * 0.55, at);
  tone('sawtooth', from * 1.03, to * 0.985, seconds * 0.94, volume * 0.13, at + 0.03);
};
/** All of its weight on the ice. */
const lands = ({ tone, hiss, knock }: Pen, volume: number, at = 0): void => {
  tone('sine', 128, 30, 0.45, volume, at);
  hiss(420, 0.3, volume * 0.7, 110, at);
  knock(620, volume * 0.6, at);
  hiss(5200, 0.12, volume * 0.6, 1800, at);
};
/** Its tines, each one higher, closer and closer to the blow. */
const chimes = (pen: Pen, notes: readonly number[], seconds: number): void => {
  let at = 0;
  for (const [i, note] of notes.entries()) {
    glass(pen, note, Math.min(0.36, seconds - at), 0.3 + i * 0.05, at);
    at += (seconds * (0.34 - i * 0.045)) / 1.0;
  }
  pen.hiss(900, seconds * 0.96, 0.2, 3600, 0.02);
};
/** Its throat over the heart: two strings that go apart. */
const gapes = (pen: Pen, seconds: number): void => {
  howl(pen, [330, 740], seconds * 0.94, 0.4, 0.02);
  pen.tone('sawtooth', 311, 622, seconds * 0.9, 0.1, 0.06);
  glass(pen, 1245, 0.3, 0.2, seconds * 0.55);
};
/** The chord of the summer that it could not digest. */
const summer = ({ pluck }: Pen, volume: number, at: number, notes = [587.3, 740, 880, 1174.7]): void =>
  notes.forEach((note, i) => pluck(note, 0.6, volume, at + i * 0.07));

export const OF_THE_HUNGER = {
  /** The wind comes over the edge and turns; its antlers come out of it, it stands on the ice and calls. */
  hungerClimb: {
    ...ITS,
    gain: 0,
    seconds: 2.4,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      howl(pen, [120, 260], 0.8, 0.34);
      howl(pen, [180, 340], 0.75, 0.4, 0.5);
      [988, 1175, 1319, 1568].forEach((note, i) => glass(pen, note, 0.4, 0.13 + i * 0.02, 0.66 + i * 0.18));
      lands(pen, 0.7, 1.35);
      howl(pen, [440, 620], 0.5, 0.5, 1.45);
      howl(pen, [620, 300], 0.46, 0.42, 1.92);
    },
  },
  /** A hoof on the ice, that sings a bit under it. */
  hungerStep: {
    ...ITS,
    gain: -6,
    seconds: 0.34,
    takes: 2,
    priority: 2,
    gap: 200,
    distance: { full: 120, half: 160 },
    write({ tone, knock, hiss }) {
      tone('sine', 104, 46, 0.18, 0.7);
      knock(880, 0.34);
      hiss(4200, 0.1, 0.3, 1900, 0.01);
      tone('sine', 1480, 1470, 0.24, 0.1, 0.02);
      knock(1240, 0.2, 0.1);
    },
  },
  /** On its hind legs. */
  hungerWarn: {
    ...WARNS,
    gain: 0,
    seconds: 1,
    distance: { full: 160, half: 200 },
    write: (pen) => chimes(pen, [1047, 1245, 1397, 1661, 1976], 1),
  },
  /** The same out of the snow. */
  hungerLoom: {
    ...WARNS,
    gain: 0,
    seconds: 1.1,
    distance: { full: 160, half: 200 },
    write(pen) {
      howl(pen, [260, 520], 0.4, 0.2);
      chimes(pen, [1047, 1245, 1397, 1661, 1976], 1.1);
    },
  },
  /** Its hooves, the plates that break and the blades that come up. */
  hungerSlam: {
    ...ITS,
    gain: -3,
    seconds: 0.9,
    priority: 5,
    ducks: 'hard',
    write(pen) {
      lands(pen, 1);
      cracks(pen, 12, 0.03, 0.4, 0.34);
      glass(pen, 1319, 0.4, 0.16, 0.05);
      glass(pen, 1760, 0.4, 0.12, 0.14);
      cracks(pen, 6, 0.45, 0.85, 0.14);
    },
  },
  hungerGape: { ...FOR_ALL, gain: 2, seconds: 1, write: (pen) => gapes(pen, 1) },
  hungerLurk: { ...FOR_ALL, gain: 2, seconds: 1.1, write: (pen) => gapes(pen, 1.1) },
  hungerMaw: { ...FOR_ALL, gain: 2, seconds: 0.9, write: (pen) => gapes(pen, 0.9) },
  /** All the cold there is goes in, and what it freezes on its way rings higher and higher. */
  hungerInhale: {
    ...FOR_ALL,
    gain: 0,
    seconds: 1.9,
    write(pen) {
      pen.hiss(500, 1.86, 0.5, 4200);
      pen.tone('triangle', 147, 440, 1.86, 0.3);
      for (let i = 0; i < 9; i++) glass(pen, 1175 * 1.06 ** i, 0.18, 0.1 + i * 0.015, 0.2 + i * 0.185);
    },
  },
  /** It lets it out, and all of it falls as ice. */
  hungerBlast: {
    ...ITS,
    gain: -2,
    seconds: 0.9,
    priority: 5,
    write(pen) {
      pen.hiss(4600, 0.7, 0.8, 700);
      howl(pen, [520, 170], 0.7, 0.5);
      cracks(pen, 12, 0.08, 0.8, 0.22);
      [2093, 1760, 1480].forEach((note, i) => glass(pen, note, 0.3, 0.12, 0.12 + i * 0.13));
    },
  },
  /** Cut short: it coughs, and what it has in its belly is heard. */
  hungerChoke: {
    ...ITS,
    gain: 0,
    seconds: 1.3,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      const { hiss, tone, knock } = pen;
      knock(1500, 0.6);
      for (const [i, at] of [0.02, 0.3, 0.55].entries()) {
        hiss(1500 - i * 200, 0.16, 0.7 - i * 0.12, 500, at);
        tone('sawtooth', 300 - i * 30, 150, 0.15, 0.2, at);
      }
      summer(pen, 0.3, 0.42);
    },
  },
  /** Some of its ice breaks off, falls in pieces, and the rest shuts. */
  hungerCrack: {
    ...ITS,
    gain: 0,
    seconds: 1.3,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      pen.knock(1900, 0.7);
      pen.hiss(5200, 0.2, 0.8, 1300);
      pen.tone('sine', 190, 55, 0.35, 0.7);
      cracks(pen, 14, 0.06, 0.6, 0.32);
      [1480, 1175, 988].forEach((note, i) => glass(pen, note, 0.35, 0.18, 0.6 + i * 0.16));
      pen.knock(420, 0.5, 1.06);
    },
  },
  /** It howls, and by the end only the wind is left. */
  hungerScatter: {
    ...ITS,
    gain: 0,
    seconds: 1.4,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      howl(pen, [294, 700], 0.6, 0.55);
      howl(pen, [700, 240], 0.84, 0.5, 0.52);
      pen.hiss(1200, 1.1, 0.5, 5200, 0.28);
      cracks(pen, 8, 0.35, 1.25, 0.12);
    },
  },
  /** It is snow again. */
  hungerWind: {
    ...ITS,
    gain: -4,
    seconds: 0.7,
    priority: 3,
    write(pen) {
      howl(pen, [240, 480], 0.66, 0.4);
      pen.hiss(3000, 0.6, 0.3, 900, 0.05);
    },
  },
  /** Found: all of its snow falls at once. */
  hungerBared: {
    ...ITS,
    gain: 0,
    seconds: 1.3,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      pen.hiss(3800, 0.35, 0.8, 500);
      lands(pen, 0.6, 0.12);
      [1760, 1480, 1175, 880].forEach((note, i) => glass(pen, note, 0.3, 0.2, 0.05 + i * 0.09));
      summer(pen, 0.34, 0.5);
    },
  },
  /** The storm grows. */
  hungerGust: {
    ...ITS,
    gain: 0,
    seconds: 1.5,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      howl(pen, [220, 587], 0.8, 0.6);
      howl(pen, [330, 830], 0.94, 0.6, 0.5);
      pen.tone('triangle', 73, 110, 1.42, 0.4);
      cracks(pen, 10, 0.2, 1.4, 0.14);
    },
  },
  /** Nothing is left of the storm, and its throat is as empty as the rest of it. */
  hungerHollow: {
    ...ITS,
    gain: 0,
    seconds: 1.5,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      pen.hiss(5200, 0.3, 0.8, 600);
      cracks(pen, 16, 0.02, 0.5, 0.34);
      lands(pen, 0.6, 0.1);
      howl(pen, [196, 466], 0.46, 0.6, 0.42);
      howl(pen, [466, 147], 0.6, 0.6, 0.86);
      pen.tone('sawtooth', 98, 73, 0.98, 0.16, 0.48);
    },
  },
  /** It takes in what there is in the store: wood that rattles, more and more often. */
  hungerCrave: {
    ...FOR_ALL,
    gain: 0,
    seconds: 1.9,
    write(pen) {
      pen.hiss(400, 1.86, 0.5, 3600);
      pen.tone('triangle', 131, 415, 1.86, 0.34);
      let at = 0.1;
      for (let i = 0; at < 1.82; i++) {
        pen.knock(520 + i * 46 + ((i * 89) % 160), 0.3 + at * 0.1, at);
        at += 0.26 - at * 0.1;
      }
      for (const [i, note] of [587, 740, 880, 1175].entries()) glass(pen, note, 0.2, 0.14, 0.5 + i * 0.32);
    },
  },
  /** And swallows it. */
  hungerGorge: {
    ...ITS,
    gain: 0,
    seconds: 0.9,
    priority: 5,
    write(pen) {
      const { tone, knock, hiss } = pen;
      knock(700, 0.5);
      for (const [i, at] of [0.06, 0.26, 0.44].entries()) {
        tone('sine', 420 - i * 80, 120, 0.17, 0.7, at);
        knock(360 - i * 50, 0.3, at + 0.1);
      }
      hiss(900, 0.35, 0.4, 300, 0.5);
    },
  },
  /** Crystals that shut over a plot, a lantern or the store. */
  hungerFreeze: {
    ...ITS,
    gain: -4,
    seconds: 0.45,
    voices: 3,
    priority: 4,
    distance: { full: 90, half: 160 },
    write(pen) {
      cracks(pen, 8, 0, 0.24, 0.32);
      [1568, 1976, 2349].forEach((note, i) => glass(pen, note, 0.22, 0.16, 0.05 + i * 0.07));
    },
  },
  /** It gives, and drips. */
  hungerThaw: {
    ...ITS,
    gain: -4,
    seconds: 0.45,
    voices: 3,
    priority: 3,
    distance: { full: 90, half: 160 },
    write(pen) {
      pen.knock(1400, 0.4);
      pen.hiss(4200, 0.1, 0.4, 1500);
      [0.1, 0.19, 0.31].forEach((at, i) => pen.tone('sine', 700 + i * 260, 1500 + i * 300, 0.07, 0.3, at));
    },
  },
  /** The last blow. Its light gets out, all of it thaws, drop by drop, and the summer that it had is heard whole. */
  hungerDeath: {
    ...ITS,
    gain: -2,
    seconds: 2.7,
    priority: 5,
    pitch: 0,
    distance: null,
    ducks: 'hard',
    write(pen) {
      const { hiss, tone, pluck } = pen;
      glass(pen, 1175, 0.6, 0.4);
      hiss(5200, 0.3, 0.8, 900);
      howl(pen, [587, 147], 0.9, 0.5, 0.1);
      cracks(pen, 10, 0.1, 0.8, 0.24);
      hiss(700, 0.9, 0.34, 1900, 0.8);
      for (let i = 0; i < 9; i++)
        tone('sine', 640 + ((i * 331) % 620), 1300 + ((i * 331) % 700), 0.07, 0.22, 0.85 + i * 0.13);
      // In the key of the day that comes.
      [293.7, 440, 587.3, 740, 880, 1174.7].forEach((note, i) => pluck(note, 0.9, 0.2, 1.2 + i * 0.12));
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
