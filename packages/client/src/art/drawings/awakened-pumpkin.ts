import type { EntityDrawing } from '../drawing.ts';
import { carve, gourd, lobed } from '../gourd.ts';
import { INK, RAMPS, SIGNS, type Color } from '../palette.ts';
import {
  around,
  blaze,
  burst,
  cycle,
  film,
  risen,
  shadow,
  sparks,
  struckDown,
  wave,
  whole,
  type Pose,
} from '../parts.ts';
import { Sketch } from '../sketch.ts';

// All weight: a huge face over two short roots, with two smaller fruits as fists at the end of its vines.

const SIZE = { width: 104, height: 92 };
const [X, Y] = [52, 80];
const { leaf: LEAF, pumpkin: SKIN, root: ROOT } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  /** Of its step, in turns. Without it, its feet are on the ground. */
  step?: number;
  up?: number;
  /** From 0 to 1: its fists are over its head. Below 0, on the ground at its sides. */
  fists?: number;
  /** How flat it is against the ground, from 0 to 1. Below 0, stretched upwards. */
  flat?: number;
  /** Pixels that it leans to where it looks. */
  lean?: number;
  /** How open its mouth is, from 0 to 1. */
  mouth?: number;
  late?: number;
  eyes?: Color | null;
}

function pumpkin(how: Doing = {}): Required<Pose> {
  const { step, up = 0, fists = 0, flat = 0, lean = 0, mouth = 0, late = 0, eyes = SIGNS.plantEye } = how;
  const body = blank(),
    glow = blank();
  const foot = Y - up;
  const [rx, ry] = [15.5 + flat * 3.5, 12.5 - flat * 3.4];
  const middle = { x: X + lean, y: foot - 5 - ry + flat * 2 };

  for (const side of [-1, 1]) {
    const turn = (step ?? 0) + (side < 0 ? 0 : 0.5);
    const swing = step === undefined ? 0 : Math.cos(turn * Math.PI * 2) * 3,
      lift = step === undefined ? 0 : Math.max(0, wave(turn)) * 3.4;
    const [x, y] = [X + side * (7.5 + flat * 2) + swing, Y - 1.8 - lift - (side < 0 ? 0.8 : 0)];
    body.tube(
      [
        [X + side * 6 + lean * 0.5, foot - 7],
        [x, y],
      ],
      [3, 2.6],
      ROOT,
      { edge: INK },
    );
    body.ball(x + 1.4, y + 0.2, 4.2, 2.2, ROOT, { edge: INK });
  }

  /** From its shoulder, out and up or down to the fist, which comes a bit later than the rest. */
  const arm = (side: number): void => {
    const drag = wave(late + (side < 0 ? 0 : 0.5)) * 1.6;
    const high = Math.max(0, fists),
      low = Math.max(0, -fists);
    const fist = {
      x: middle.x + side * (rx + 6 - high * 9 + low * 3) + (1 - high) * drag * 0.4,
      y: middle.y + 6 + drag - high * (ry + 19) + low * (foot - middle.y - 10),
    };
    body.tube(
      [
        [middle.x + side * (rx - 3), middle.y - 2],
        [middle.x + side * (rx + 9), middle.y - 3 - high * 9],
        [fist.x, fist.y],
      ],
      [1.8, 2.4],
      LEAF.slice(0, 4),
      { edge: INK },
    );
    gourd(body, { x: fist.x, y: fist.y, rx: 5.2, ry: 4.8, stem: null });
  };
  // High, its fists are behind its head; low, in front of it all.
  if (fists > 0) for (const side of [-1, 1]) arm(side);
  gourd(body, { x: middle.x, y: middle.y, rx, ry, stem: wave(late) * 1.2 });
  lobed(body, middle.x - 7, middle.y - ry + 1, 4.8, -0.05 + wave(late) * 0.015);
  lobed(body, middle.x + 7, middle.y - ry + 1.4, 4.4, 0.05 + wave(late + 0.2) * 0.015, LEAF.slice(1));
  carve(body, glow, {
    x: middle.x + 1.5,
    y: middle.y - 0.5,
    size: 0.98 + flat * 0.1,
    mouth,
    eyes,
    fire: eyes === SIGNS.spark ? RAMPS.fire[3] : SKIN[3],
  });
  if (fists <= 0) for (const side of [-1, 1]) arm(side);
  return { ground: shadow(blank(), X + lean * 0.5, Y, 19 + flat * 4 - up * 0.5), body, glow };
}

/** Its shell opens in big pieces, with the light that it had inside for a moment, and its fists roll away. */
function pieces(t: number): Pose {
  const body = burst(blank(), X, Y - 16, t, {
    angles: around(11, 0.03),
    reach: 30,
    flat: 0.75,
    fall: 4,
    rise: 5,
    size: 6.4,
    ramp: SKIN,
  });
  for (const side of [-1, 1])
    gourd(body, {
      x: X + side * (18 + 14 * t),
      y: Y - 5 - 8 * Math.sin(Math.min(1, t * 1.4) * Math.PI),
      rx: 5 - t * 1.6,
      ry: 4.6 - t * 1.6,
      rolled: side * t * 0.7,
      stem: null,
    });
  const glow = burst(blank(), X, Y - 16, t, { angles: around(7, 0.1), reach: 16, rise: 6, size: 4, ramp: RAMPS.fire });
  return { ground: shadow(blank(), X, Y, 18 * (1 - t)), body, glow: t < 0.7 ? glow : blank() };
}

export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    rest: film(
      cycle(4, (late) => pumpkin({ late, flat: 0.08 + 0.08 * wave(late) })),
      { ticks: 7, loop: true },
    ),
    /** It sways: each step comes down with all its weight. */
    walk: film(
      cycle(4, (step) =>
        pumpkin({
          step,
          late: step + 0.3,
          up: Math.abs(wave(step)) * 1.8,
          flat: 0.2 - Math.abs(wave(step)) * 0.25,
          lean: wave(step) * 1.4,
        }),
      ),
      { ticks: 4.5, loop: true },
    ),
    /** It bends, takes its fists up over its head and holds them there, shaking. They land on frame 6. */
    raise: film(
      [
        pumpkin({ flat: 0.5, fists: -0.3 }),
        pumpkin({ flat: -0.05, fists: 0.5, late: 0.2, mouth: 0.3 }),
        pumpkin({ flat: -0.25, fists: 1, up: 1, late: 0.4, mouth: 0.8, eyes: SIGNS.spark }),
        pumpkin({ flat: -0.25, fists: 1.06, up: 1, lean: -1, late: 0.6, mouth: 1, eyes: SIGNS.spark }),
        pumpkin({ flat: -0.25, fists: 1, up: 1, lean: 1, late: 0.8, mouth: 1, eyes: SIGNS.spark }),
        pumpkin({ flat: -0.3, fists: 1.1, up: 2, late: 1, mouth: 1, eyes: SIGNS.spark }),
        pumpkin({ flat: 1, fists: -1, mouth: 0.6, eyes: SIGNS.spark }),
        pumpkin({ flat: 0.8, fists: -1, mouth: 0.4 }),
        pumpkin({ flat: 0.2, fists: -0.4, late: 0.4 }),
      ],
      { ticks: [4, 3, 5, 4, 4, 4, 3, 3, 3], impact: 6 },
    ),
    /** On its way to the heart: leaning on it all, with its fists ahead and its mouth open. */
    loose: film(
      cycle(4, (step) =>
        pumpkin({
          step,
          late: step + 0.3,
          up: Math.abs(wave(step)) * 2,
          fists: 0.28,
          lean: 3 + wave(step),
          mouth: 0.7,
        }),
      ),
      { ticks: 4, loop: true },
    ),
    /** It opens wide and falls with its whole face on what it bites. */
    gnaw: film(
      [
        pumpkin({ flat: 0.3, lean: -2, mouth: 0.4 }),
        pumpkin({ flat: -0.2, lean: -5, up: 2, mouth: 1, fists: 0.3, late: 0.3, eyes: SIGNS.spark }),
        pumpkin({ flat: 0.4, lean: 8, mouth: 1, fists: 0.1, late: 0.6, eyes: SIGNS.spark }),
        pumpkin({ flat: 0.5, lean: 7, late: 0.8, eyes: SIGNS.spark }),
      ],
      { ticks: [3, 9, 2, 3], impact: 2 },
    ),
    birth: film(
      [
        risen(pumpkin({ eyes: null }), 30, Y, blank),
        risen(pumpkin({ eyes: null, fists: 0.8 }), 17, Y, blank),
        risen(pumpkin({ fists: 1, mouth: 0.8, flat: -0.2 }), 5, Y, blank),
        pumpkin({ fists: 1, mouth: 1, up: 2, flat: -0.3, late: 0.3 }),
        pumpkin({ fists: -0.6, flat: 0.8, mouth: 0.4, late: 0.6 }),
      ],
      { ticks: [3, 3, 3, 4, 4] },
    ),
    hurt: film(sparks(blank, X + 2, Y - 17, 14), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-13, 11, 13],
        [13, 9, 12],
        [0, 22, 20],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        struckDown(pumpkin({ fists: 0.6, flat: -0.1, lean: -3 })),
        whole(pumpkin({ fists: 0.2, flat: 0.6, mouth: 1, lean: -2, eyes: null })),
        pieces(0.2),
        pieces(0.45),
        pieces(0.7),
        pieces(0.92),
      ],
      { ticks: [2, 2, 2, 3, 3, 3] },
    ),
  },
} satisfies EntityDrawing;
