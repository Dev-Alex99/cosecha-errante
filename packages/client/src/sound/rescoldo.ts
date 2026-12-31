import type { Pen, Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// The Rescoldo: slabs of basalt, some of which sing when they are struck, coals that crackle and a furnace that breathes.
// Its times are those of its states.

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

/** A slab that sings: its second voice, much higher, goes out first. */
const slab = ({ tone, knock }: Pen, note: number, seconds: number, volume: number, at = 0): void => {
  knock(note * 1.3, volume * 0.9, at);
  tone('sine', note, note * 0.995, seconds, volume, at);
  tone('sine', note * 2.76, note * 2.74, seconds * 0.45, volume * 0.5, at);
};
/** Coals: short, dry and never at the same distance. */
const crackle = ({ hiss, knock }: Pen, count: number, from: number, to: number, volume: number): void => {
  for (let i = 0; i < count; i++) {
    const at = from + ((to - from) * (i + ((i * 7) % 5) / 6)) / count;
    if (i % 3) hiss(2400 + ((i * 677) % 1900), 0.03, volume, 1500, at);
    else knock(1100 + ((i * 419) % 900), volume * 0.8, at);
  }
};
/** Rock against rock: a lot of small blows, lower or higher by the end. */
const grinds = (
  { knock, hiss }: Pen,
  [from, to]: readonly [number, number],
  seconds: number,
  volume: number,
  at = 0,
): void => {
  const count = Math.round(seconds * 15);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    knock((from + (to - from) * t) * (1 + ((i * 5) % 7) / 16), volume * (0.6 + ((i * 3) % 5) / 10), at + t * seconds);
  }
  hiss(from * 1.6, seconds, volume * 0.5, to * 1.6, at);
};
/** The furnace: air that goes in, or out, over a very low note. */
const breath = (
  { tone, hiss }: Pen,
  [from, to]: readonly [number, number],
  seconds: number,
  volume: number,
  at = 0,
): void => {
  hiss(from, seconds, volume, to, at);
  tone('triangle', from / 7, to / 7, seconds, volume * 0.8, at);
};
/** Something that weighs that much gets to the ground. */
const lands = ({ tone, hiss, knock }: Pen, volume: number, at = 0): void => {
  tone('sine', 112, 26, 0.6, volume, at);
  hiss(300, 0.45, volume, 70, at);
  knock(230, volume * 0.6, at);
  knock(350, volume * 0.4, at + 0.03);
};

export const OF_THE_RESCOLDO = {
  /** The ground gives, what comes up through it grinds, its weight falls and its chimneys start to roar. */
  emberClimb: {
    ...ITS,
    gain: 0,
    seconds: 3.3,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      const { hiss, tone } = pen;
      hiss(260, 0.6, 0.6, 90);
      grinds(pen, [180, 330], 1.7, 0.28, 0.05);
      tone('triangle', 41, 74, 1.7, 0.4, 0.05);
      for (const [i, at] of [0.3, 0.8, 1.25].entries()) slab(pen, 220 + i * 40, 0.5, 0.16, at);
      lands(pen, 0.9, 1.86);
      breath(pen, [360, 1500], 0.9, 0.42, 2.1);
      crackle(pen, 14, 2.1, 3.2, 0.2);
    },
  },
  /** A foot, and the fist that it drags. */
  emberStep: {
    ...ITS,
    gain: -5,
    seconds: 0.42,
    takes: 2,
    priority: 2,
    gap: 200,
    distance: { full: 120, half: 160 },
    write(pen) {
      const { tone, knock, hiss } = pen;
      tone('sine', 84, 34, 0.26, 0.8);
      knock(210, 0.3);
      knock(300, 0.14, 0.07);
      hiss(620, 0.24, 0.16, 300, 0.12);
    },
  },
  /** Three slabs, each one higher, and the air that goes up with the hammer. The rest that warn are voices or a crowd. */
  emberWarn: {
    ...WARNS,
    gain: 0,
    seconds: 1,
    distance: { full: 160, half: 200 },
    write(pen) {
      for (const [i, note] of [523, 622, 784].entries()) slab(pen, note, 0.32, 0.36 + i * 0.07, i * 0.31);
      pen.hiss(600, 0.96, 0.24, 2600, 0.02);
    },
  },
  /** The second blow and the third: there is only time for two. */
  emberChain: {
    ...WARNS,
    gain: 0,
    seconds: 0.7,
    distance: { full: 200, half: 220 },
    write(pen) {
      slab(pen, 784, 0.3, 0.4);
      slab(pen, 932, 0.36, 0.48, 0.3);
      pen.hiss(900, 0.66, 0.24, 3000, 0.02);
    },
  },
  /** The hammer, the ground that rings under it and what jumps. */
  emberSlam: {
    ...ITS,
    gain: -3.5,
    seconds: 0.9,
    priority: 5,
    voices: 2,
    ducks: 'hard',
    write(pen) {
      lands(pen, 1);
      slab(pen, 196, 0.6, 0.3, 0.01);
      pen.hiss(2600, 0.14, 0.4, 900);
      [0.24, 0.33, 0.45, 0.6].forEach((at, i) => pen.knock(290 + ((i * 83) % 170), 0.24 - i * 0.04, at));
      crackle(pen, 7, 0.15, 0.8, 0.16);
    },
  },
  /** It breathes in all that it can over the heart: for everybody. */
  emberGape: {
    ...WARNS,
    gain: 2,
    seconds: 1,
    distance: { full: 260, half: 300 },
    ducks: 'soft',
    write(pen) {
      const { tone } = pen;
      grinds(pen, [420, 640], 0.35, 0.3);
      breath(pen, [700, 2900], 0.9, 0.4, 0.08);
      tone('sawtooth', 311, 587, 0.9, 0.12, 0.08);
      tone('sawtooth', 330, 611, 0.86, 0.09, 0.1);
    },
  },
  /** Red hot: it sizzles, and that goes down as it cools. */
  emberGlow: {
    ...ITS,
    gain: -4,
    seconds: 3.4,
    priority: 4,
    write(pen) {
      const { hiss, tone } = pen;
      hiss(1200, 0.5, 0.6, 4200);
      tone('triangle', 82, 147, 0.5, 0.4);
      slab(pen, 440, 0.6, 0.24, 0.3);
      hiss(4200, 2.9, 0.22, 1700, 0.45);
      crackle(pen, 24, 0.5, 3.2, 0.24);
    },
  },
  /** A whole plate: it splits, flies and falls in pieces. */
  emberCrack: {
    ...ITS,
    gain: 0,
    seconds: 1.3,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      const { hiss, knock } = pen;
      knock(1500, 0.6);
      hiss(3400, 0.16, 0.7, 800);
      slab(pen, 370, 0.5, 0.34, 0.02);
      pen.tone('sine', 150, 46, 0.4, 0.7, 0.02);
      [0.46, 0.55, 0.61, 0.74, 0.9, 1.08].forEach((at, i) => knock(700 - ((i * 131) % 420), 0.3 - i * 0.035, at));
    },
  },
  /** All that was left of its crust comes down, and it roars. */
  emberShed: {
    ...ITS,
    gain: 0,
    seconds: 2,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      pen.hiss(2800, 0.3, 0.7, 500);
      for (const [i, note] of [392, 330, 262, 196].entries()) slab(pen, note, 0.4, 0.26, i * 0.09);
      grinds(pen, [900, 240], 0.7, 0.32, 0.05);
      lands(pen, 0.7, 0.4);
      breath(pen, [420, 1900], 1.2, 0.5, 0.72);
      pen.tone('sawtooth', 98, 139, 1.1, 0.14, 0.75);
      crackle(pen, 16, 0.75, 1.9, 0.22);
    },
  },
  /** Its fist goes in, and what is below answers from further and further up. */
  emberStoke: {
    ...WARNS,
    gain: 0,
    seconds: 1.4,
    distance: { full: 260, half: 300 },
    ducks: 'soft',
    write(pen) {
      lands(pen, 0.5);
      for (const [i, note] of [466, 494, 554, 622, 698].entries())
        slab(pen, note, 0.3, 0.18 + i * 0.05, 0.12 + i * 0.25);
      pen.tone('triangle', 55, 131, 1.35, 0.4, 0.03);
      pen.hiss(300, 1.3, 0.3, 1700, 0.08);
    },
  },
  /** Its chimneys throw all that they have. */
  emberPour: {
    ...ITS,
    gain: -3,
    seconds: 2.3,
    priority: 3,
    write(pen) {
      breath(pen, [1500, 520], 2.2, 0.4);
      for (let i = 0; i < 9; i++) pen.tone('sine', 190 + ((i * 67) % 110), 420, 0.09, 0.3, 0.1 + i * 0.23);
      crackle(pen, 20, 0.1, 2.2, 0.2);
    },
  },
  /** Its chest gives, and from then on a heart is heard. */
  emberOpen: {
    ...ITS,
    gain: 0,
    seconds: 2,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      const { tone, hiss } = pen;
      pen.knock(900, 0.6);
      hiss(3000, 0.4, 0.7, 400);
      grinds(pen, [300, 800], 0.55, 0.32, 0.04);
      breath(pen, [500, 2400], 0.8, 0.5, 0.5);
      for (const at of [0.7, 0.95, 1.4, 1.65]) {
        tone('sine', 98, 44, 0.2, 0.8, at);
        tone('triangle', 392, 196, 0.1, 0.16, at);
      }
      slab(pen, 587, 0.6, 0.2, 1.4);
    },
  },
  /** A bellows, twice, on its own heart. */
  emberKindle: {
    ...ITS,
    gain: 0,
    seconds: 1.2,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      breath(pen, [600, 2200], 0.42, 0.45);
      breath(pen, [700, 3000], 0.55, 0.6, 0.55);
      crackle(pen, 12, 0.3, 1.15, 0.26);
      slab(pen, 554, 0.4, 0.24, 0.55);
    },
  },
  /** The ground that is about to open: it cracks more and more often. */
  emberSwell: {
    ...ITS,
    gain: -3,
    seconds: 3,
    voices: 2,
    priority: 4,
    distance: { full: 90, half: 160 },
    write(pen) {
      const { tone, knock, hiss } = pen;
      tone('triangle', 49, 98, 2.95, 0.4);
      hiss(240, 2.95, 0.3, 1100);
      let at = 0;
      for (let i = 0; at < 2.9; i++) {
        knock(330 + i * 22 + ((i * 89) % 120), 0.3 + at * 0.06, at);
        at += 0.34 - at * 0.09;
      }
    },
  },
  /** It opens: a gulp, a splash and what burns. */
  emberLava: {
    ...ITS,
    gain: -2,
    seconds: 0.9,
    voices: 2,
    priority: 4,
    distance: { full: 90, half: 160 },
    write(pen) {
      const { tone, hiss } = pen;
      tone('sine', 82, 210, 0.16, 0.8);
      tone('sine', 170, 40, 0.4, 0.8, 0.1);
      hiss(900, 0.6, 0.7, 260, 0.08);
      hiss(3600, 0.7, 0.28, 1300, 0.12);
      crackle(pen, 8, 0.2, 0.85, 0.2);
    },
  },
  /** The last blow; its fire goes down and out, there is a moment without anything, and all of it falls. */
  emberDeath: {
    ...ITS,
    gain: -2,
    seconds: 3,
    priority: 5,
    pitch: 0,
    distance: null,
    ducks: 'hard',
    write(pen) {
      const { tone, hiss, pluck } = pen;
      slab(pen, 294, 0.6, 0.5);
      hiss(2600, 0.3, 0.7, 700);
      breath(pen, [2200, 240], 0.95, 0.5, 0.12);
      tone('sawtooth', 147, 49, 0.9, 0.14, 0.12);
      grinds(pen, [700, 200], 0.7, 0.4, 1.2);
      lands(pen, 1, 1.42);
      [1.66, 1.78, 1.95, 2.2].forEach((at, i) => pen.knock(420 - i * 60, 0.26 - i * 0.04, at));
      crackle(pen, 6, 1.9, 2.8, 0.1);
      // The first light of the day, in the key of what comes.
      [293.7, 440, 587.3].forEach((note, i) => pluck(note, 0.9, 0.12, 2 + i * 0.16));
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
