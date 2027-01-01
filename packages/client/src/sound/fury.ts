import type { Recipe, Pen } from './recipe.ts';
import type { SoundName } from './sounds.ts';

// The Queen once she is angry: what she lays, the gown that breaks and all that she does without it. Her throat is the one of
// `queen.ts`, higher and thinner, and what clicked under the gown is now in the open. It arrives apart.

const HERS = {
  group: 'effects',
  takes: 1,
  voices: 1,
  pitch: 0.3,
  gap: 80,
  distance: { full: 240, half: 280 },
  ducks: null,
} as const;
/** Three notes that are almost one, and shake. */
const scream = ({ tone }: Pen, from: number, to: number, seconds: number, volume: number, at = 0): void => {
  tone('sawtooth', from, to, seconds, volume, at);
  tone('sawtooth', from * 1.09, to * 1.05, seconds * 0.92, volume * 0.8, at + 0.015);
  tone('square', from / 2, to / 2, seconds, volume * 0.4, at);
};
/** Many small ones, each time closer together. */
const rattle = ({ knock }: Pen, from: number, to: number, note: number, volume: number): void => {
  let at = from;
  for (let i = 0; at < to; i++) {
    knock(note + ((i * 211) % 420), volume * (0.5 + (at - from) / (to - from) / 2), at);
    at += 0.11 - ((at - from) / (to - from)) * 0.075;
  }
};

/** `lasts`: until she sets off. */
const aims = (lasts: number): Recipe => ({
  ...HERS,
  group: 'warnings',
  gain: 1,
  seconds: lasts,
  pitch: 0,
  priority: 5,
  gap: 150,
  distance: { full: 260, half: 300 },
  ducks: 'hard',
  write(pen) {
    const { tone, hiss } = pen;
    scream(pen, 420, 1560, lasts * 0.98, 0.12);
    [0.02, 0.26, 0.47, 0.64, 0.78, 0.89].forEach((at, i) => {
      hiss(620 + i * 180, 0.13 * lasts, 0.42, 1500 + i * 260, at * lasts);
      tone('triangle', 200 + i * 40, 120, 0.09 * lasts, 0.3, at * lasts);
    });
    tone('square', 1175, 1245, 0.16 * lasts, 0.06, 0.6 * lasts);
    tone('square', 1397, 1480, 0.16 * lasts, 0.08, 0.8 * lasts);
  },
});

export const OF_HER_FURY = {
  /** She pushes three times, and something soft and heavy stays on the shell. */
  queenLay: {
    ...HERS,
    gain: 0,
    seconds: 1.6,
    priority: 4,
    ducks: 'soft',
    write(pen) {
      const { tone, hiss, knock } = pen;
      [0, 0.38, 0.74].forEach((at, i) => {
        tone('triangle', 150 + i * 34, 96 + i * 20, 0.3, 0.4, at);
        hiss(520 + i * 160, 0.28, 0.35, 240, at);
      });
      scream(pen, 610, 380, 0.24, 0.08, 0.74);
      tone('sine', 420, 74, 0.26, 0.85, 1.08);
      hiss(820, 0.24, 0.55, 200, 1.1);
      knock(220, 0.5, 1.16);
      tone('sine', 88, 60, 0.12, 0.5, 1.34);
      tone('sine', 88, 60, 0.12, 0.4, 1.5);
    },
  },
  /** It beats when it falls. From there on it is seen how little is left. */
  broodBeats: {
    ...HERS,
    gain: -4,
    seconds: 1.7,
    voices: 2,
    priority: 2,
    distance: { full: 120, half: 140 },
    write({ tone, hiss }) {
      for (const at of [0, 0.55, 1.1]) {
        tone('sine', 96, 58, 0.14, 0.7, at);
        tone('sine', 82, 50, 0.16, 0.5, at + 0.2);
        hiss(1300, 0.12, 0.1, 700, at + 0.02);
      }
    },
  },
  /** The seams go one by one, all at once, and what was inside screams for the first time. */
  queenShed: {
    ...HERS,
    gain: 0,
    seconds: 2.2,
    pitch: 0,
    priority: 5,
    distance: { full: 320, half: 340 },
    ducks: 'hard',
    write(pen) {
      const { tone, hiss, knock } = pen;
      rattle(pen, 0.02, 0.88, 520, 0.4);
      for (const at of [0.1, 0.34, 0.54, 0.7, 0.81]) hiss(1500 + at * 1400, 0.1, 0.35, 700, at);
      hiss(500, 0.6, 0.3, 2600, 0.3);
      tone('sawtooth', 110, 330, 0.86, 0.12, 0.04);
      tone('sine', 150, 30, 0.7, 1, 0.9);
      hiss(3600, 0.5, 0.75, 500, 0.9);
      knock(310, 0.7, 0.9);
      scream(pen, 760, 1480, 0.3, 0.15, 1.05);
      scream(pen, 1480, 900, 0.7, 0.16, 1.35);
      hiss(3000, 0.7, 0.2, 1700, 1.35);
    },
  },
  /**
   * A scream that goes up without end while her claws rake the ground, faster and faster. It is the only warning that
   * climbs a whole octave and more: whoever is in her way has to know it is not the one of the ground.
   */
  queenAim: aims(1),
  /** The last one gives less time. */
  queenAimAgain: aims(0.8),
  /** She has no patience left: the lowest scream she has, which does not end until it breaks. */
  queenRages: {
    ...HERS,
    gain: 0,
    seconds: 2,
    pitch: 0,
    priority: 5,
    distance: null,
    ducks: 'hard',
    write(pen) {
      const { tone, hiss } = pen;
      scream(pen, 210, 640, 0.5, 0.18);
      scream(pen, 640, 560, 0.7, 0.2, 0.48);
      scream(pen, 560, 170, 0.75, 0.16, 1.16);
      hiss(900, 1.7, 0.5, 2400, 0.1);
      tone('sine', 95, 40, 1.6, 0.8, 0.2);
    },
  },
  /** Something very big goes by very close. */
  queenCharge: {
    ...HERS,
    gain: 0,
    seconds: 1.05,
    priority: 5,
    gap: 200,
    write({ tone, hiss, knock }) {
      hiss(600, 0.3, 0.8, 2800);
      hiss(2400, 0.8, 0.5, 300, 0.22);
      tone('sawtooth', 210, 84, 0.9, 0.14, 0.02);
      for (let i = 0; i < 11; i++) {
        knock(240 + (i % 2) * 90, 0.42 - i * 0.03, 0.02 + i * 0.085);
        tone('sine', 104, 50, 0.07, 0.5 - i * 0.035, 0.02 + i * 0.085);
      }
    },
  },
  /** The horns go in to the end, the shell complains, and she pulls. */
  queenStuck: {
    ...HERS,
    gain: 0,
    seconds: 2.3,
    priority: 5,
    ducks: 'hard',
    write(pen) {
      const { tone, hiss, knock } = pen;
      tone('sine', 150, 30, 0.5, 1);
      knock(640, 0.7);
      knock(1500, 0.4, 0.015);
      hiss(380, 0.45, 0.9, 80);
      // It goes on shaking, as a knife on a table.
      for (let i = 0; i < 9; i++) knock(880 - i * 14, 0.34 * 0.76 ** i, 0.1 + i * 0.052);
      [0.72, 1.2, 1.66].forEach((at, i) => {
        tone('triangle', 128, 176 + i * 16, 0.3, 0.3, at);
        scream(pen, 520 + i * 70, 380, 0.26, 0.06, at + 0.04);
        hiss(420, 0.24, 0.25, 760, at);
      });
    },
  },
  /** She has hit somebody: it is short, and does not stop her for long. */
  queenSkid: {
    ...HERS,
    gain: 0,
    seconds: 0.8,
    priority: 5,
    ducks: 'soft',
    write(pen) {
      const { tone, hiss, knock } = pen;
      tone('sine', 190, 44, 0.3, 0.95);
      knock(420, 0.65);
      knock(900, 0.3, 0.02);
      hiss(1900, 0.6, 0.5, 260, 0.06);
      scream(pen, 900, 1200, 0.2, 0.09, 0.34);
    },
  },
  /** The horn breaks, she cries like somebody small, and the earth shuts over her. */
  queenFlees: {
    ...HERS,
    gain: 0,
    seconds: 3,
    pitch: 0,
    priority: 5,
    distance: null,
    ducks: 'hard',
    write(pen) {
      const { tone, hiss, knock } = pen;
      knock(1180, 0.8);
      knock(1720, 0.5, 0.02);
      tone('sine', 160, 48, 0.4, 0.8);
      // It bounces until it stays.
      [0.3, 0.52, 0.66, 0.74].forEach((at, i) => knock(1500 - i * 60, 0.3 - i * 0.06, at));
      scream(pen, 1240, 560, 0.7, 0.13, 0.16);
      scream(pen, 620, 480, 0.3, 0.06, 1.04);
      hiss(2600, 0.5, 0.25, 4200, 1.3);
      hiss(700, 1.1, 0.6, 120, 1.74);
      tone('sine', 120, 34, 1, 0.6, 1.78);
      [1.8, 1.92, 2.02, 2.16, 2.28, 2.44, 2.64].forEach((at, i) => knock(430 - i * 34, 0.3 - i * 0.03, at));
    },
  },
  /** She chews paper and sticks it, a mouthful after another and faster, and with all of it on she calls. */
  queenMend: {
    ...HERS,
    gain: 0,
    seconds: 2,
    pitch: 0,
    priority: 5,
    distance: { full: 320, half: 340 },
    ducks: 'soft',
    write(pen) {
      const { tone, hiss, knock } = pen;
      [0.04, 0.27, 0.48, 0.67, 0.84, 0.99, 1.12, 1.23].forEach((at, i) => {
        hiss(1500 + i * 190, 0.13, 0.36, 3100 + i * 160, at);
        hiss(700, 0.06, 0.3, 320, at + 0.09);
        knock(300 + i * 42, 0.3, at + 0.1);
      });
      tone('triangle', 98, 262, 1.36, 0.22, 0.02);
      scream(pen, 392, 784, 0.24, 0.13, 1.38);
      scream(pen, 784, 698, 0.36, 0.15, 1.6);
      hiss(1200, 0.5, 0.3, 3600, 1.4);
    },
  },
  /** All that paper comes off in one go, and her call goes back into her throat. */
  queenTorn: {
    ...HERS,
    gain: 0,
    seconds: 1.2,
    priority: 5,
    distance: { full: 320, half: 340 },
    ducks: 'soft',
    write(pen) {
      const { tone, hiss, knock } = pen;
      knock(520, 0.6);
      hiss(4200, 0.26, 0.85, 1100, 0.01);
      hiss(2600, 0.2, 0.6, 700, 0.16);
      scream(pen, 980, 330, 0.34, 0.14, 0.05);
      tone('sine', 170, 52, 0.3, 0.7, 0.02);
      // It falls around her, in pieces.
      [0.42, 0.55, 0.66, 0.8, 0.96].forEach((at, i) => hiss(2300 - i * 260, 0.14, 0.26 - i * 0.03, 1100 - i * 120, at));
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;

/** The dawn that is not one, before she is there: what she brings grows, and she gets in front of the sun. */
export const OF_HER_RETURN = {
  /** Leaves that open all around, from here outwards, and a chord that goes up with them. */
  forestGrows: {
    ...HERS,
    gain: 0,
    seconds: 2.4,
    pitch: 0,
    priority: 5,
    distance: null,
    ducks: 'soft',
    write({ tone, hiss, pluck }) {
      hiss(700, 1.9, 0.35, 5200);
      hiss(2600, 1.2, 0.18, 6400, 0.7);
      tone('sine', 73, 147, 1.8, 0.4);
      [293.7, 370, 440, 587.3, 740, 880, 1174.7].forEach((note, i) => pluck(note, 0.7, 0.14, i * 0.2));
    },
  },
  /** The light goes, backwards: what had opened closes. */
  sunShuts: {
    ...HERS,
    gain: 0,
    seconds: 2.2,
    pitch: 0,
    priority: 5,
    distance: null,
    ducks: 'hard',
    write(pen) {
      const { tone, hiss, pluck } = pen;
      [587.3, 440, 293.7, 277.2].forEach((f, i) => pluck(f, 0.5, 0.16, i * 0.12));
      tone('sawtooth', 294, 69, 1.5, 0.12, 0.1);
      tone('sawtooth', 311, 73, 1.5, 0.1, 0.12);
      tone('sine', 110, 28, 1.8, 0.9, 0.3);
      hiss(1800, 1.4, 0.4, 90, 0.1);
      scream(pen, 240, 520, 0.8, 0.07, 1.3);
    },
  },
} satisfies Partial<Record<SoundName, Recipe>>;
