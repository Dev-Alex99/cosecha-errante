import { beard, bulb, plume, sorrow, tear } from '../bulb.ts';
import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Color, type Ramp } from '../palette.ts';
import { around, blaze, cycle, film, risen, shadow, sparks, wave, type Pose } from '../parts.ts';
import { dice } from '../rock.ts';
import { Sketch, mix } from '../sketch.ts';

// Whoever cries most of all of them: a tall drop on a beard of roots, dressed in its dry skin. Each layer that it loses
// leaves it smaller and whiter, up to a heart with two big eyes.

const SIZE = { width: 96, height: 84 };
const [X, Y] = [48, 72];
const { straw: COPPER, stream: WATER, linen: PAPER, snow: SNOW, blossom: BLUSH } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** What is seen of it with that many layers less. `skirt`: the pieces of dry skin that hang around it. */
interface Coat {
  r: number;
  neck: number;
  ramp: Ramp;
  skirt: readonly number[];
  leaves: number;
}
const COATS: readonly Coat[] = [
  { r: 12, neck: 21, ramp: COPPER, skirt: [-0.7, 0.7, -1.1, 1.1, -0.5, 0.5], leaves: 0.92 },
  { r: 10.8, neck: 19, ramp: PAPER, skirt: [-0.7, 0.7, -1.1, 1.1], leaves: 0.84 },
  { r: 9.6, neck: 17, ramp: [PAPER[1], PAPER[2], PAPER[3], PAPER[4]], skirt: [-1, 1], leaves: 0.74 },
  { r: 8.4, neck: 15, ramp: [PAPER[2], PAPER[3], PAPER[4], SNOW[4]], skirt: [], leaves: 0.6 },
  { r: 7.2, neck: 12, ramp: [SNOW[2], SNOW[3], SNOW[4], SIGNS.spark], skirt: [], leaves: 0.45 },
];

interface Doing {
  step?: number;
  late?: number;
  up?: number;
  lean?: number;
  /** From 0, as it walks, to 1: its skirt open to the sides and up. Below 0, shut around it. */
  open?: number;
  squash?: number;
  mouth?: number;
  weeps?: number;
  eyes?: Color | null;
}

function onion(less: number, how: Doing = {}): Required<Pose> {
  const { step, late = 0, up = 0, lean = 0, open = 0, squash = 1, mouth = 0.3, weeps = 0.5 } = how;
  const { eyes = SIGNS.plantEye } = how;
  const { r, neck: tall, ramp, skirt, leaves } = COATS[less];
  const size = r / 11.5;
  const body = blank(),
    glow = blank();
  const foot = Y - up,
    legs = mix(5, 7, size);
  const middle = { x: X + lean, y: foot - legs - r / squash };
  const neck = tall / squash;
  beard(body, X + lean * 0.3, foot - legs - 2, 17 * size, legs + 2, step === undefined ? 0 : wave(step) * 2.4);

  /** The dry skin, in pieces that end in a point. */
  const peel = (at: number, front: boolean): void => {
    const side = Math.sign(at),
      far = Math.abs(at);
    const from = { x: middle.x + at * 8 * size, y: middle.y + r * (0.72 - far * 0.25) };
    const out = (at * (7 + open * 9) + side * (1 + wave(late + far * 0.3) * 0.8)) * size,
      tip = (6 - far * 2 - open * (6 + far * 9)) * size;
    body.tube(
      [
        [from.x, from.y],
        [from.x + out * 0.9, from.y + 1 - open * 2],
        [from.x + out * 1.15, from.y + tip],
      ],
      [3.6 * size, 3 * size, 0.4],
      front ? COPPER.slice(0, 4) : COPPER.slice(0, 3),
      { edge: INK, bias: far < 0.3 ? 0 : 0.05 },
    );
  };
  for (const at of skirt.slice(0, 2)) peel(at, false);
  plume(body, middle.x + lean * 0.5, middle.y - neck + 2, leaves, -lean * 0.8 + wave(late) * 2, open < 0 ? 0.6 : 0);
  bulb(body, { x: middle.x, y: middle.y, r, neck, lean: lean * 0.5, squash, ramp, skin: less < 3 ? COPPER : PAPER });
  for (const at of skirt.slice(2)) peel(at, true);
  const face = { x: middle.x + 1.6 * size, y: middle.y - 1 };
  // The smaller it is, the more of it are its eyes.
  sorrow(body, glow, { ...face, size: 1.06 * mix(1, size, 0.7), open: 1, mouth, eyes });
  if (less >= 3)
    for (const side of [-1, 1]) body.rect(face.x + side * 6.4 * size - 1, face.y + 4 * size, 2, 1, BLUSH[2]);
  // Two streams down its cheeks, and what jumps out of them.
  if (weeps > 0)
    for (const side of [-1, 1]) {
      const x = face.x + side * 5.4 * size;
      body.tube(
        [
          [x, face.y + 3 * size],
          [x + side * 1.4, face.y + 10 * size],
        ],
        [0.8, 1.1],
        WATER.slice(2),
      );
      const t = (late + (side < 0 ? 0 : 0.5) + 1) % 1;
      tear(
        body,
        x + side * (4 + t * 9 * weeps),
        face.y + 2 - Math.sin(t * Math.PI) * 7 * weeps + t * 12,
        1.5 - t * 0.5,
      );
    }
  return { ground: shadow(blank(), X + lean * 0.4, Y, 15 * size + Math.max(0, open) * 5 - up * 0.5), body, glow };
}

/** The layer that comes off: two halves that open to the sides, turn over and fall, and shreds of it. */
function peels(t: number, ramp: Ramp): Pose {
  const body = blank(),
    ground = blank();
  const lands = Math.min(1, t / 0.7);
  for (const side of [-1, 1]) {
    const x = X + side * (9 + lands * 21),
      y = Y - 18 - Math.sin(lands * Math.PI * 0.72) * 18 + lands * 30,
      turn = side * (0.3 + lands * 2.5);
    const at = (along: number, across: number): [number, number] => [
      x + Math.cos(turn) * across - Math.sin(turn) * along,
      y + Math.sin(turn) * across + Math.cos(turn) * along,
    ];
    if (t > 0.86) continue;
    // Curved as what it came from, and thin.
    body.tube(
      [at(-10, side * -3), at(-3, side * 3), at(4, side * 3.4), at(10, side * -3)],
      [0.8, 3.1, 3.3, 0.7],
      ramp,
      {
        edge: INK,
      },
    );
    shadow(ground, x, Y + 2, 6 * lands);
  }
  for (const [i, turn] of around(9, 0.06).entries()) {
    if (t > 0.72) break;
    const a = turn * Math.PI * 2,
      far = 10 + t * (22 + dice(i, 3) * 14);
    const size = 2.5 * (1 - t);
    body.ball(X + Math.cos(a) * far, Y - 16 + Math.sin(a) * far * 0.6 + t * t * 22, size, size * 0.6, ramp.slice(1), {
      edge: INK,
    });
  }
  return { ground, body };
}
/** Its first instant is a flash with its shape. */
const PEELS = [0.02, 0.14, 0.28, 0.44, 0.6, 0.78];

const walk = (less: number): ClipDrawing =>
  film(
    cycle(4, (step) =>
      onion(less, {
        step,
        late: step,
        up: Math.abs(wave(step)) * (2 + less * 0.7),
        lean: wave(step) * 1.6,
        open: 0.15 * wave(step + 0.2),
      }),
    ),
    { ticks: less > 2 ? 3 : 4, loop: true },
  );
/** It shuts itself up, fills its lungs, and opens crying in every direction on frame 4. */
const wail = (less: number): ClipDrawing =>
  film(
    [
      onion(less, { squash: 1.12, open: -0.3, mouth: 0, weeps: 0 }),
      onion(less, { squash: 1.2, open: -0.6, mouth: 0, weeps: 0, late: 0.2 }),
      onion(less, { squash: 0.88, open: -0.4, mouth: 0.4, weeps: 0.3, late: 0.5, eyes: SIGNS.spark }),
      onion(less, { squash: 0.84, open: -0.2, up: 1, mouth: 0.6, weeps: 0.4, late: 0.7, eyes: SIGNS.spark }),
      onion(less, { squash: 1.16, open: 1.1, mouth: 1.2, weeps: 1.6, late: 0.25, eyes: SIGNS.spark }),
      onion(less, { squash: 1.08, open: 0.9, mouth: 1.1, weeps: 1.4, late: 0.55 }),
      onion(less, { open: 0.4, mouth: 0.6, weeps: 1, late: 0.85 }),
    ],
    { ticks: [3, 5, 6, 8, 3, 4, 4], impact: 4 },
  );

export default {
  pack: 'onion',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    walk: walk(0),
    walk1: walk(1),
    walk2: walk(2),
    walk3: walk(3),
    walk4: walk(4),
    wail: wail(0),
    wail1: wail(1),
    wail2: wail(2),
    wail3: wail(3),
    wail4: wail(4),
    /** It comes out shut in its skin, and the first thing that it does is to cry. */
    birth: film(
      [
        risen(onion(0, { eyes: null, open: -0.5, mouth: 0, weeps: 0 }), 30, Y, blank),
        risen(onion(0, { eyes: null, open: -0.5, mouth: 0, weeps: 0, late: 0.2 }), 16, Y, blank),
        risen(onion(0, { squash: 0.9, open: -0.2, weeps: 0, late: 0.4 }), 5, Y, blank),
        onion(0, { squash: 0.9, up: 3, open: 0.8, mouth: 1, weeps: 1.2, late: 0.6 }),
        onion(0, { squash: 1.1, open: 0.3, mouth: 0.6, weeps: 0.8, late: 0.8 }),
      ],
      { ticks: [3, 3, 2, 4, 4] },
    ),
    hurt: film(sparks(blank, X + 3, Y - 16, 11), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-9, 9, 11],
        [9, 8, 10],
        [0, 13, 18],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    /** Its dry skin, and any of the rest. */
    husk: film(
      PEELS.map((t) => peels(t, COPPER)),
      { ticks: [2, 2, 3, 3, 3, 4] },
    ),
    peel: film(
      PEELS.map((t) => peels(t, [PAPER[2], PAPER[3], PAPER[4], SNOW[4]])),
      { ticks: [2, 2, 3, 3, 3, 4] },
    ),
  },
} satisfies EntityDrawing;
