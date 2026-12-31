import type { Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// The village: wood on wood, a lyre and a beast that lets out all its breath. Its melodies are in the key of the music.

/** Nothing here comes from the rest of the sounds, which arrive on their own: one more file would be shared by both. */
const THERE = {
  group: 'effects',
  takes: 1,
  priority: 3,
  voices: 2,
  pitch: 0.5,
  gap: 60,
  distance: { full: 90, half: 150 },
  ducks: null,
} as const;
/** For everybody, wherever they are, and always in tune. */
const HEARD = { voices: 1, pitch: 0, priority: 4, distance: null } as const;

export const OF_THE_VILLAGE = {
  /** The shell touches the ground, what was on it settles, and the breath that it had been holding. */
  lieDown: {
    ...THERE,
    ...HEARD,
    gain: -2,
    seconds: 2.2,
    ducks: 'soft',
    write({ tone, hiss, knock }) {
      tone('sine', 98, 31, 0.6, 1);
      hiss(260, 0.6, 1, 70);
      [0.05, 0.13, 0.24, 0.4].forEach((at, i) => knock(300 - i * 34, 0.4 - i * 0.08, at));
      hiss(520, 1.3, 0.5, 170, 0.62);
      tone('triangle', 88, 52, 1.2, 0.3, 0.66);
      tone('sine', 131, 82, 1.1, 0.2, 0.7);
    },
  },
  /** It falls in a basket, and a string says thanks. */
  give: {
    ...THERE,
    gain: -6,
    seconds: 0.5,
    takes: 3,
    pitch: 0.3,
    write({ hiss, knock, pluck }) {
      hiss(900, 0.1, 0.3, 420);
      knock(330, 0.35);
      pluck(440, 0.3, 0.2, 0.05);
      pluck(587.3, 0.38, 0.2, 0.12);
    },
  },
  /** What a boss left: heavy, and it rings. */
  relic: {
    ...THERE,
    ...HEARD,
    gain: -4,
    seconds: 1.6,
    write({ tone, pluck, knock }) {
      knock(210, 0.6);
      tone('sine', 146.8, 146.8, 1.1, 0.35);
      [293.7, 370, 440, 587.3, 740].forEach((f, i) => pluck(f, 0.9, 0.22, 0.06 + i * 0.09));
      tone('sine', 1174.7, 1174.7, 0.9, 0.06, 0.45);
    },
  },
  /** A board gets to its place. */
  plank: {
    ...THERE,
    gain: -8,
    seconds: 0.25,
    takes: 3,
    pitch: 1.4,
    priority: 2,
    write({ hiss, knock }) {
      knock(270, 0.6);
      knock(410, 0.3, 0.018);
      hiss(700, 0.08, 0.35, 260);
    },
  },
  /** A nail that goes in. */
  hammer: {
    ...THERE,
    gain: -11,
    seconds: 0.2,
    takes: 3,
    pitch: 0.8,
    priority: 1,
    gap: 120,
    write({ tone, knock }) {
      knock(620, 0.6);
      tone('triangle', 1760, 1700, 0.09, 0.12);
      knock(300, 0.25, 0.012);
    },
  },
  /** All that was missing comes down in a second and a half, faster and faster, and the lyre when it stands. */
  built: {
    ...THERE,
    ...HEARD,
    gain: -2,
    seconds: 3.2,
    priority: 5,
    ducks: 'soft',
    write({ tone, hiss, knock, pluck }) {
      let at = 0;
      for (let i = 0; at < 1.5; i++) {
        knock(250 + ((i * 97) % 220), 0.24 + at * 0.12, at);
        hiss(620, 0.06, 0.16, 280, at);
        at += 0.15 - at * 0.06;
      }
      tone('sine', 110, 40, 0.45, 0.8, 1.6);
      hiss(300, 0.4, 0.7, 90, 1.6);
      knock(240, 0.6, 1.6);
      [293.7, 440, 587.3, 740, 880].forEach((f, i) => pluck(f, 1.2, 0.24, 1.62 + i * 0.075));
      for (const f of [146.8, 220]) tone('triangle', f, f, 1.3, 0.16, 1.62);
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
