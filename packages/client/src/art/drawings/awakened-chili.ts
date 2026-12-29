import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Color } from '../palette.ts';
import {
  around,
  blaze,
  burst,
  cycle,
  film,
  flame,
  risen,
  shadow,
  sparks,
  struckDown,
  wave,
  whole,
  type Pose,
} from '../parts.ts';
import { Sketch } from '../sketch.ts';

// A bull: the fruit bent in a C, with its cap as horns and its tip, which burns, as a tail. It looks to the right.

const SIZE = { width: 80, height: 66 };
const [X, Y] = [40, 57];
const { chili: HOT, leaf: LEAF, root: ROOT, maw: MAW, linen: LINEN, fire: FIRE } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  /** Of its step, in turns. Without it, its feet are on the ground. */
  step?: number;
  /** Pixels that its body is over its place. */
  up?: number;
  /** Pixels that its head is ahead, and lower. */
  ahead?: number;
  low?: number;
  /** From 0 to 1: stretched, with its tail behind it, as when it runs. */
  run?: number;
  /** Which front foot scratches the ground, and how far back it is. */
  paw?: number;
  /** How open its mouth is, from 0 to 1. */
  mouth?: number;
  /** How tall the flame of its tail is, and where it is in its turn. */
  blazing?: number;
  late?: number;
  /** It breathes out through the nose. */
  snort?: boolean;
  eyes?: Color | null;
}

function chili(how: Doing = {}): Required<Pose> {
  const { step, up = 0, ahead = 0, low = 0, run = 0, paw = 0, mouth = 0, blazing = 1, late = 0, snort = false } = how;
  const { eyes = SIGNS.plantEye } = how;
  const body = blank(),
    glow = blank();
  const foot = Y - up;
  const head = { x: X + 7 + ahead, y: foot - 15 + low };
  const hip = { x: X - 9 - run * 5, y: foot - 9 - run * 2 };
  const tip = { x: X - 14 - run * 10 + wave(late) * 1.4, y: foot - 24 + run * 12 + wave(late + 0.2) };

  // Four short legs: the two of each side go opposite, and in a run the front ones go with each other.
  const leg = (x: number, near: boolean, phase: number, back = 0): void => {
    const turn = (step ?? 0) + phase;
    const swing = step === undefined ? 0 : Math.cos(turn * Math.PI * 2) * (3.4 + run * 4),
      lift = step === undefined ? 0 : Math.max(0, wave(turn)) * (3 + run * 2);
    const fx = X + x + swing - back * 7,
      fy = Y - (near ? 1 : 3) - lift - Math.abs(back) * 1.5;
    const ramp = near ? ROOT : ROOT.slice(0, 3);
    body.tube(
      [
        [X + x * 0.85 + ahead * 0.3, foot - 8],
        [(X + x + fx) / 2 + 1, (foot - 8 + fy) / 2],
        [fx, fy],
      ],
      [2.2, 1.5],
      ramp,
      { edge: INK },
    );
    body.tube(
      [
        [fx, fy],
        [fx + 2.4, fy + 0.3],
      ],
      [1.5, 1],
      ramp,
    );
  };
  leg(-6, false, 0.5);
  leg(7, false, run > 0 ? 0.1 : 0);
  const front = (): void => leg(6, true, run > 0 ? 0.6 : 0.5, paw);
  // With its head down, that leg is behind it.
  const behind = low >= 3 && run === 0;
  if (behind) front();

  body.tube(
    [
      [head.x, head.y + 1],
      [X + 2 + ahead * 0.4, foot - 5],
      [hip.x, hip.y + 2],
      [tip.x, tip.y],
    ],
    [7.4, 7.2, 5.2, 1.4],
    HOT,
    { edge: INK },
  );
  // The light on its back.
  body.tube(
    [
      [head.x - 6, head.y - 1],
      [X - 3 + ahead * 0.3, foot - 13],
      [hip.x, hip.y - 3],
    ],
    [0.9, 0.5],
    [HOT[4]],
  );
  if (blazing > 0) flame(glow, tip.x, tip.y + 2, (9 + run * 3) * blazing, late);
  leg(-5, true, 0);
  if (!behind) front();

  // The cap, and the two horns that grow from it.
  const cap = { x: head.x - 0.5, y: head.y - 6 };
  body.tube(
    [
      [cap.x, cap.y - 1],
      [cap.x - 2, cap.y - 5],
    ],
    [1.5, 1.1],
    LEAF.slice(0, 3),
    { edge: INK },
  );
  body.ball(cap.x, cap.y, 6.6, 3.2, LEAF, { edge: INK });
  for (const side of [-1, 1])
    body.tube(
      [
        [cap.x + side * 4, cap.y],
        [cap.x + side * 11, cap.y + low * 0.2],
        [cap.x + side * 9.5 + low * 0.5, cap.y - 8 + low * 0.35],
      ],
      [2.1, 1.6, 0.5],
      LEAF.slice(1),
      { edge: INK },
    );

  const face = { x: head.x + 1.5, y: head.y + 0.5 };
  for (const side of [-1, 1]) {
    const x = face.x + side * 3.4;
    body.poly(
      [
        [face.x + side * 0.8, face.y + 0.5],
        [x + side * 2.8, face.y - 3],
        [x + side * 2.8, face.y + 2.5],
        [face.x + side * 1.4, face.y + 3],
      ],
      MAW[0],
    );
    if (eyes === null) body.rect(x - 1.5, face.y + 0.5, 3, 1, INK);
    else {
      glow.rect(x - 1, face.y - 0.5, 2, 2, eyes);
      body.dot(x - (side < 0 ? 0 : 1), face.y + 1.5, INK);
    }
  }
  const jaw = { x: face.x + 0.5, y: face.y + 5.5 };
  body.ball(jaw.x, jaw.y + mouth, 3.8, 1.5 + mouth * 2.4, [MAW[0]]);
  if (mouth > 0.5) glow.ball(jaw.x, jaw.y + 1 + mouth, 2, 1.6, [FIRE[1]]);
  for (const dx of [-3, -1, 1]) body.rect(jaw.x + dx, jaw.y - 0.8 - mouth, 1, 1 + Math.round(mouth), LINEN[4]);
  if (snort)
    for (const side of [-1, 1])
      body
        .ball(face.x + side * 8, face.y + 5, 2.4, 1.8, LINEN.slice(2))
        .ball(face.x + side * 11, face.y + 3.5, 1.4, 1.2, LINEN.slice(2));
  return { ground: shadow(blank(), X + ahead * 0.3 - run * 2, Y, 14 + run * 3 - up * 0.5), body, glow };
}

/** Its feet throw soil behind it. */
function kicking(pose: Required<Pose>, t: number, x: number): Pose {
  const { ground, body, glow } = pose;
  burst(body, X + x, Y - 1, t, {
    angles: [0.52, 0.57, 0.63, 0.7],
    reach: 13,
    rise: 3,
    fall: 4,
    size: 2,
    ramp: RAMPS.soil.slice(1),
  });
  return { ground, body, glow };
}

/** Its body goes to pieces, its horns fall and the fire goes out last. */
function pieces(t: number): Pose {
  const body = burst(blank(), X, Y - 14, t, {
    angles: around(9, 0.05),
    reach: 21,
    flat: 0.8,
    fall: 9,
    rise: 4,
    size: 4.4,
    ramp: HOT,
  });
  for (const side of [-1, 1]) {
    const x = X + 6 + side * (8 + 8 * t),
      y = Y - 22 + t * t * 19;
    body.tube(
      [
        [x - side * 4, y + 1],
        [x + side * 1, y + 2],
        [x + side * 2, y - 5 + t * 3],
      ],
      [1.8, 0.5],
      LEAF.slice(1),
      { edge: INK },
    );
  }
  const glow = blank();
  if (t < 0.7) flame(glow, X - 13 - t * 8, Y - 18 + t * 14, 9 * (1 - t), t * 2);
  return { ground: shadow(blank(), X, Y, 12 * (1 - t)), body, glow };
}

export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    rest: film(
      cycle(4, (late) => chili({ late, up: 0.5 + 0.5 * wave(late) })),
      { ticks: 5, loop: true },
    ),
    walk: film(
      cycle(4, (step) => chili({ step, late: step, up: Math.abs(wave(step)) * 1.4, ahead: 1 + wave(step * 2) * 0.5 })),
      { ticks: 2.5, loop: true },
    ),
    /** It lowers its horns and scratches the ground twice. It leaves on the last frame. */
    brace: film(
      [
        chili({ ahead: -1, up: 1, late: 0 }),
        chili({ ahead: -4, low: 3, late: 0.3, blazing: 1.3, eyes: SIGNS.spark }),
        kicking(chili({ ahead: -5, low: 6, paw: 1, late: 0.5, blazing: 1.5, eyes: SIGNS.spark }), 0.3, 2),
        chili({ ahead: -5, low: 6, late: 0.7, blazing: 1.6, snort: true, eyes: SIGNS.spark }),
        kicking(chili({ ahead: -6, low: 7, paw: 1, late: 0.9, blazing: 1.7, eyes: SIGNS.spark }), 0.4, 2),
        chili({ ahead: -6, low: 7, late: 1.1, blazing: 1.8, snort: true, eyes: SIGNS.spark }),
        chili({ ahead: 6, low: 8, run: 1, step: 0.1, blazing: 1.8, eyes: SIGNS.spark }),
      ],
      { ticks: [2, 2, 3, 3, 3, 3, 3], impact: 6 },
    ),
    charge: film(
      cycle(4, (step, i) =>
        kicking(
          chili({
            step,
            run: 1,
            ahead: 6 + wave(step) * 1.5,
            low: 8,
            up: Math.abs(wave(step)) * 3,
            late: step,
            blazing: 1.7,
            eyes: SIGNS.spark,
          }),
          (i + 1) / 5,
          -12,
        ),
      ),
      { ticks: 2, loop: true },
    ),
    /** On its way to the heart: with its mouth open and its tail well lit. */
    loose: film(
      cycle(4, (step) =>
        chili({ step, late: step, up: Math.abs(wave(step)) * 2, ahead: 3, low: 1, mouth: 0.8, blazing: 1.5 }),
      ),
      { ticks: 2.5, loop: true },
    ),
    /** Its head goes up with its mouth open and falls on what it bites. */
    gnaw: film(
      [
        chili({ ahead: -2, mouth: 0.4 }),
        chili({ ahead: -4, low: -4, mouth: 1, blazing: 1.4, late: 0.3, eyes: SIGNS.spark }),
        chili({ ahead: 7, low: 5, mouth: 1, blazing: 1.6, late: 0.5, eyes: SIGNS.spark }),
        chili({ ahead: 6, low: 6, blazing: 1.2, late: 0.7, eyes: SIGNS.spark }),
      ],
      { ticks: [3, 9, 2, 3], impact: 2 },
    ),
    birth: film(
      [
        risen(chili({ eyes: null, blazing: 0 }), 27, Y, blank),
        risen(chili({ eyes: null, blazing: 0.4 }), 14, Y, blank),
        risen(chili({ mouth: 1, blazing: 1, low: -3 }), 4, Y, blank),
        chili({ mouth: 1, up: 3, low: -4, blazing: 2, late: 0.3 }),
        chili({ low: 3, blazing: 1.3, snort: true, late: 0.6 }),
      ],
      { ticks: [3, 3, 2, 4, 4] },
    ),
    hurt: film(sparks(blank, X + 3, Y - 14, 11), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-9, 10, 11],
        [8, 9, 10],
        [0, 14, 16],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        struckDown(chili({ ahead: -4, low: -3, blazing: 0 })),
        whole(chili({ ahead: -5, low: 5, mouth: 1, up: -1, blazing: 0.6, eyes: null })),
        pieces(0.2),
        pieces(0.5),
        pieces(0.85),
      ],
      { ticks: [2, 2, 2, 3, 4] },
    ),
  },
} satisfies EntityDrawing;
