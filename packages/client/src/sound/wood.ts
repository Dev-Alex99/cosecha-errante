import { COMMON, EVERYWHERE, MELODY, type Recipe } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// Wood, strings and shells: docs/SONIDO.md. The melodies are in D major, as the music is.

const [B3, D4, F4S, A4, B4, D5, F5S] = [246.9, 293.7, 370, 440, 493.9, 587.3, 740];
/** It says something of the farm, and is heard from any place of it. */
const FARM = { full: 160, half: 200 } as const;
const PAGE = { ...MELODY, group: 'interface', distance: null, voices: 1 } as const;

export const MADE_OF_WOOD = {
  // Parasites: shells that click.
  hatch: {
    ...COMMON,
    gain: -3.5,
    seconds: 0.3,
    priority: 1,
    gap: 150,
    write({ knock, hiss }) {
      hiss(1200, 0.28, 0.2, 3200);
      [1500, 1900, 1650, 2300].forEach((f, i) => knock(f, 0.16, i * 0.055));
    },
  },
  /** It lasts as long as what the locust takes to jump on the heart. */
  locustWarn: {
    ...COMMON,
    gain: 0,
    seconds: 0.4,
    priority: 3,
    gap: 100,
    write({ knock }) {
      [0, 0.12, 0.21, 0.28, 0.33].forEach((at, i) => knock(1300 + i * 130, 0.25, at));
    },
  },
  /** A shot that ends without hurting anybody. */
  spent: {
    ...COMMON,
    gain: -3,
    seconds: 0.07,
    priority: 1,
    voices: 3,
    pitch: 1.5,
    gap: 60,
    write: ({ knock }) => knock(860, 0.2),
  },

  // Plants: fibre that is torn and strings that groan.
  loose: {
    ...COMMON,
    gain: 3.5,
    seconds: 0.55,
    distance: FARM,
    write({ tone, hiss }) {
      tone('sawtooth', 110, 175, 0.55, 0.16);
      tone('sawtooth', 116, 180, 0.5, 0.12, 0.03);
      hiss(800, 0.35, 0.3, 1900, 0.05);
    },
  },
  gnaw: {
    ...COMMON,
    gain: 3.5,
    seconds: 0.36,
    gap: 200,
    distance: FARM,
    write({ knock, hiss }) {
      for (const at of [0, 0.17]) {
        hiss(1100, 0.13, 0.4, 420, at);
        knock(330, 0.3, at);
      }
    },
  },
  ripe: {
    ...MELODY,
    gain: -3,
    seconds: 0.6,
    priority: 2,
    gap: 120,
    distance: FARM,
    write({ pluck }) {
      pluck(A4, 0.4, 0.22);
      pluck(D5, 0.5, 0.25, 0.1);
    },
  },
  /** Wicker that goes over and under, tighter each time, and a knot. It comes with the water. */
  cradle: {
    ...COMMON,
    gain: 0,
    seconds: 0.55,
    priority: 2,
    distance: FARM,
    write({ knock, hiss, pluck }) {
      [0, 0.09, 0.17, 0.24].forEach((at, i) => {
        hiss(1500 + i * 250, 0.07, 0.2, 2300 + i * 250, at);
        knock(420 + i * 90, 0.2, at + 0.04);
      });
      pluck(D5, 0.22, 0.2, 0.29);
    },
  },
  /** The harvest goes on up, with a string for each of the three. */
  bounty: {
    ...MELODY,
    gain: -2,
    seconds: 0.7,
    priority: 3,
    distance: FARM,
    write({ pluck, knock }) {
      knock(520, 0.25);
      [A4, D5, F5S].forEach((f, i) => pluck(f, 0.4, 0.25, 0.08 + i * 0.09));
    },
  },
  /** What is thrown goes up, and the mouth shuts on it 13 ticks later: a big bite and the string of being well fed. */
  feast: {
    ...MELODY,
    gain: 0,
    seconds: 1.1,
    priority: 3,
    distance: null,
    write({ pluck, knock, hiss }) {
      hiss(900, 0.3, 0.12, 2200);
      knock(180, 0.5, 0.43);
      knock(260, 0.35, 0.5);
      hiss(1500, 0.16, 0.25, 500, 0.44);
      [D4, A4, D5].forEach((f, i) => pluck(f, 0.45, 0.22, 0.5 + i * 0.08));
    },
  },
  drop: {
    ...COMMON,
    gain: -2.5,
    seconds: 0.12,
    priority: 2,
    write({ knock, hiss }) {
      knock(230, 0.4);
      hiss(900, 0.1, 0.15, 400);
    },
  },
  expiring: {
    ...COMMON,
    gain: 0,
    seconds: 0.22,
    priority: 2,
    write({ knock }) {
      knock(980, 0.25);
      knock(780, 0.25, 0.14);
    },
  },
  wither: { ...COMMON, gain: -3, seconds: 0.35, priority: 2, write: ({ hiss }) => hiss(2400, 0.35, 0.4, 500) },

  // Players.
  help: {
    ...MELODY,
    gain: -2,
    seconds: 0.5,
    gap: 400,
    write({ pluck }) {
      pluck(F4S, 0.3, 0.25);
      pluck(A4, 0.38, 0.22, 0.12);
    },
  },
  /** Somebody comes, or the connection does. */
  join: {
    ...PAGE,
    gain: 0,
    seconds: 0.8,
    priority: 4,
    gap: 200,
    write: ({ pluck }) => [D4, A4, D5, F5S].forEach((f, i) => pluck(f, 0.4, 0.22, i * 0.1)),
  },
  leave: {
    ...PAGE,
    gain: 0,
    seconds: 0.8,
    priority: 4,
    gap: 200,
    write: ({ pluck }) => [D5, A4, F4S, B3].forEach((f, i) => pluck(f, 0.4, 0.22, i * 0.1)),
  },

  // What it eats: a dry bite and the breath that it takes away, or something big that takes long to chew.
  feedChili: {
    ...COMMON,
    gain: 3.5,
    seconds: 1.1,
    voices: 4,
    gap: 120,
    ducks: 'soft',
    write({ tone, hiss, knock }) {
      knock(620, 0.3);
      knock(540, 0.3, 0.14);
      hiss(1500, 0.12, 0.35, 700);
      tone('triangle', 130, 260, 0.2, 0.3, 0.3);
      hiss(500, 0.6, 0.9, 2100, 0.46);
      tone('sawtooth', 150, 82, 0.55, 0.16, 0.46);
    },
  },
  feedPumpkin: {
    ...COMMON,
    gain: -2,
    seconds: 1.3,
    voices: 4,
    gap: 120,
    ducks: 'soft',
    write({ tone, hiss, knock }) {
      [0, 0.26, 0.5].forEach((at, i) => {
        knock(300 - i * 30, 0.45 - i * 0.1, at);
        hiss(820 - i * 150, 0.2, 0.55 - i * 0.12, 300, at);
      });
      tone('sine', 120, 66, 0.3, 0.6);
      tone('triangle', 98, 88, 0.55, 0.5, 0.72);
      tone('triangle', 196, 175, 0.5, 0.2, 0.74);
    },
  },

  // The beast. What is over 300 Hz is there for the speakers of a phone.
  beastSnort: {
    ...COMMON,
    gain: -2,
    seconds: 0.6,
    voices: 1,
    gap: 2000,
    distance: null,
    write({ tone, hiss }) {
      hiss(420, 0.25, 0.8, 170);
      hiss(520, 0.32, 0.9, 150, 0.27);
      tone('triangle', 105, 62, 0.4, 0.4, 0.2);
    },
  },
  beastRumble: {
    ...COMMON,
    gain: -5.5,
    seconds: 1.1,
    voices: 1,
    gap: 6000,
    distance: null,
    write({ tone, hiss }) {
      tone('triangle', 72, 108, 0.5, 0.6);
      tone('triangle', 112, 58, 0.65, 0.6, 0.42);
      [0.12, 0.3, 0.55, 0.72, 0.86].forEach((at, i) => tone('sine', 210 + (i % 3) * 60, 340, 0.1, 0.22, at));
      hiss(260, 0.9, 0.3, 160);
    },
  },
  /** It starts to hurry: four steps, each one stronger, under a string that goes up. */
  beastRun: {
    ...COMMON,
    gain: 0,
    seconds: 0.75,
    priority: 4,
    voices: 1,
    gap: 1500,
    distance: null,
    write({ tone, knock, pluck }) {
      [0, 0.12, 0.32, 0.44].forEach((at, i) => {
        tone('sine', 120, 58, 0.16, 0.35 + i * 0.1, at);
        knock(390 + i * 40, 0.16 + i * 0.04, at);
      });
      [D4, F4S, A4, D5].forEach((f, i) => pluck(f, 0.26, 0.2, i * 0.12 + 0.06));
    },
  },
  /** Its heart gets some life back. */
  beastHeal: {
    ...MELODY,
    gain: -1,
    seconds: 0.9,
    voices: 3,
    gap: 250,
    distance: null,
    write({ tone, pluck }) {
      tone('sine', 88, 98, 0.8, 0.35);
      [A4, D5, F5S].forEach((f, i) => pluck(f, 0.5, 0.2, i * 0.13));
    },
  },
  beastPain: {
    ...COMMON,
    gain: -0.5,
    seconds: 0.9,
    priority: 4,
    voices: 1,
    gap: 1500,
    distance: null,
    write({ tone, hiss }) {
      tone('sawtooth', 178, 74, 0.9, 0.26);
      tone('triangle', 356, 150, 0.7, 0.2);
      hiss(500, 0.5, 0.35, 180);
    },
  },

  // The interface.
  open: {
    ...PAGE,
    gain: 0,
    seconds: 0.4,
    write({ knock, pluck }) {
      knock(420, 0.2);
      pluck(D4, 0.34, 0.18, 0.04);
    },
  },
  denied: {
    ...PAGE,
    gain: 0,
    seconds: 0.2,
    gap: 150,
    write({ knock }) {
      knock(210, 0.45);
      knock(170, 0.45, 0.1);
    },
  },
  last: {
    ...PAGE,
    gain: 0,
    seconds: 0.45,
    write({ pluck }) {
      pluck(B4, 0.2, 0.22);
      pluck(F4S, 0.34, 0.22, 0.1);
    },
  },
  full: {
    ...PAGE,
    gain: 0,
    seconds: 0.3,
    gap: 1000,
    write: ({ knock }) => [0, 0.09, 0.18].forEach((at) => knock(520, 0.3, at)),
  },
  /** A plant goes for the heart and nobody sees it: the clapper of a village. */
  alarm: {
    ...COMMON,
    ...EVERYWHERE,
    ducks: 'soft',
    gain: 0,
    seconds: 0.55,
    voices: 1,
    gap: 1500,
    write: ({ knock }) => [0, 0.08, 0.16, 0.3, 0.38, 0.46].forEach((at, i) => knock(i % 3 ? 760 : 1020, 0.5, at)),
  },
  /** The heart of the beast fails: two beats and a string that falls. */
  heartLow: {
    ...MELODY,
    ...EVERYWHERE,
    ducks: 'soft',
    gain: -2.5,
    seconds: 0.87,
    voices: 1,
    gap: 4000,
    write({ tone, pluck }) {
      tone('sine', 95, 50, 0.22, 0.8);
      tone('sine', 95, 50, 0.26, 0.6, 0.26);
      pluck(D5, 0.4, 0.25);
      pluck(B4, 0.6, 0.25, 0.26);
    },
  },
  /** And that of whoever plays: closer and faster. */
  lifeLow: {
    ...PAGE,
    gain: 0,
    seconds: 0.31,
    priority: 4,
    gap: 2000,
    write({ tone, knock }) {
      for (const at of [0, 0.16]) {
        tone('sine', 130, 75, 0.14, 0.6, at);
        knock(560, 0.2, at);
      }
    },
  },

  /** The shell gives way, the earth falls around, and what comes up. */
  bed: {
    ...COMMON,
    gain: 0,
    seconds: 1.25,
    takes: 1,
    pitch: 0,
    priority: 3,
    voices: 4,
    gap: 150,
    distance: FARM,
    write({ tone, hiss, knock, pluck }) {
      tone('triangle', 92, 128, 0.42, 0.4);
      hiss(380, 0.45, 0.5, 1300);
      [0.2, 0.36, 0.53].forEach((at, i) => {
        knock(250 + i * 45, 0.42, at + 0.26);
        hiss(900, 0.12, 0.3, 380, at + 0.27);
      });
      [D4, A4, D5, F5S].forEach((f, i) => pluck(f, 0.4, 0.17, 0.5 + i * 0.11));
    },
  },

  // The sap: a thick drop, the harp that says that something waits, and what climbs around whoever takes it.
  sap: {
    ...PAGE,
    gain: 0,
    seconds: 0.4,
    gap: 150,
    write({ tone, pluck }) {
      tone('sine', 310, 760, 0.09, 0.4);
      pluck(B4, 0.3, 0.2, 0.07);
    },
  },
  offer: {
    ...PAGE,
    gain: 0,
    seconds: 1.1,
    priority: 4,
    gap: 400,
    write({ pluck, knock }) {
      knock(620, 0.2);
      [B3, F4S, B4, D5].forEach((f, i) => pluck(f, 0.55, 0.22, 0.05 + i * 0.13));
    },
  },
  upgrade: {
    ...MELODY,
    gain: 0,
    seconds: 0.7,
    priority: 3,
    voices: 2,
    gap: 150,
    write({ pluck, hiss, knock }) {
      hiss(500, 0.4, 0.2, 2600);
      [D4, F4S, A4, D5, F5S].forEach((f, i) => pluck(f, 0.4, 0.2, i * 0.07));
      knock(880, 0.25, 0.42);
    },
  },
  /** The beast is content: a purr that swells and three strings that go up with the flowers. */
  beastPleased: {
    ...MELODY,
    gain: -1,
    seconds: 1.3,
    voices: 1,
    gap: 1500,
    distance: null,
    write({ tone, pluck, hiss }) {
      [0, 0.11, 0.22, 0.33, 0.44, 0.55].forEach((at, i) => {
        tone('triangle', 84 + i * 4, 76 + i * 4, 0.13, 0.2 + Math.min(i, 3) * 0.06, at);
        hiss(330, 0.08, 0.14, 240, at);
      });
      [D4, A4, F5S].forEach((f, i) => pluck(f, 0.6, 0.18, 0.18 + i * 0.16));
    },
  },
  /** It no longer is: a long breath out, and two strings that come down. */
  beastSigh: {
    ...MELODY,
    gain: -1,
    seconds: 1.2,
    voices: 1,
    gap: 1500,
    distance: null,
    write({ tone, pluck, hiss }) {
      hiss(780, 0.95, 0.5, 210);
      tone('triangle', 128, 64, 0.8, 0.32, 0.05);
      pluck(F4S, 0.45, 0.16);
      pluck(B3, 0.7, 0.18, 0.4);
    },
  },
  /** It wants no more: with its mouth shut, a short breath through its nose and two low notes. Whoever holds the key hears it now and then. */
  beastFull: {
    ...COMMON,
    gain: -4,
    seconds: 0.85,
    voices: 1,
    gap: 3500,
    distance: null,
    write({ tone, hiss, knock }) {
      hiss(460, 0.2, 0.4, 230);
      tone('triangle', 112, 96, 0.24, 0.42, 0.06);
      // What lands on its beak.
      knock(330, 0.2, 0.43);
      tone('triangle', 92, 78, 0.34, 0.5, 0.46);
      hiss(380, 0.24, 0.3, 190, 0.5);
    },
  },
  /** Another land ahead: the beast calls, long and low, the wind comes up and the strings open one by one. */
  onward: {
    ...MELODY,
    gain: 0,
    seconds: 2.4,
    priority: 4,
    voices: 1,
    gap: 3000,
    distance: null,
    write({ tone, pluck, hiss }) {
      tone('triangle', 74, 110, 1.6, 0.4);
      tone('sine', 148, 220, 1.4, 0.16, 0.08);
      hiss(300, 1.9, 0.3, 1900, 0.1);
      [D4, A4, D5, F5S].forEach((f, i) => pluck(f, 0.9, 0.17, 0.35 + i * 0.24));
    },
  },
  /** A hard grain comes out of the other side: a shell that cracks and what whistles away. */
  pierce: {
    ...COMMON,
    gain: 0,
    seconds: 0.14,
    priority: 2,
    voices: 3,
    pitch: 1.2,
    gap: 60,
    write({ knock, hiss, tone }) {
      knock(1150, 0.35);
      hiss(2600, 0.06, 0.3, 1300);
      tone('sine', 1700, 2500, 0.1, 0.08, 0.03);
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
