import { INK, RAMPS, SIGNS, type Color } from './palette.ts';
import { PETALS, blossom, shadow, type Halves, type Pose } from './parts.ts';
import { Pen, cell, clamp, dice, type P } from './rock.ts';
import { COLD, FEET, SIZE, colossus, slagPen, type Slag, type Whole } from './slag.ts';
import { Sketch } from './sketch.ts';

// What breaks of the colossus of slag, and how it ends: its fire goes out, it stays there as a statue, falls apart and,
// as in any ash, something grows.

const { lava: LAVA, leaf: LEAF } = RAMPS;

/** Pieces of its crust that fly off it. `t`: how far they are, from 0 to 1. */
export function shatter(pose: Whole, t: number, count = 26): Whole {
  const pen = slagPen(pose.body),
    shine = slagPen(pose.glow);
  const middle: P = [13, -50];
  for (let i = 0; i < count; i++) {
    const a = (dice(i, 1) * 1.7 - 1.05) * Math.PI * 0.75;
    const far = 20 + (1 - (1 - t) ** 2) * (20 + dice(i, 5) * 72);
    const at: P = [middle[0] + Math.cos(a) * far * 1.1, middle[1] + Math.sin(a) * far * 0.8 + t * t * 46 - 12 * t];
    if (at[1] > 0) continue;
    const size = (2 + dice(i, 6) ** 2 * 9) * (1 - t * 0.35);
    pen.rock(at, [size, size * 0.8], COLD, {
      size: size * 1.1,
      salt: 60 + i,
      square: 3,
      turn: dice(i, 8) + t * (dice(i, 9) - 0.5) * 1.5,
    });
    // The side that was inside is still red.
    shine.tube(
      [
        [at[0] - Math.cos(a) * size * 0.8, at[1] - Math.sin(a) * size * 0.6],
        [at[0] - Math.cos(a) * size * 0.3 + 1, at[1] - Math.sin(a) * size * 0.8],
      ],
      [0.8, 0.5],
      [LAVA[t < 0.6 ? 4 : 3]],
    );
  }
  return pose;
}

/** Something so heavy goes by so fast that it leaves its way behind, from over its head to the ground ahead. */
export function swipe(pose: Whole): Whole {
  const pen = slagPen(pose.glow);
  for (const [wide, color] of [
    [7, LAVA[2]],
    [3.6, LAVA[4]],
  ] as const)
    pen.tube(
      [
        [-14, -132],
        [44, -112],
        [58, -58],
        [40, -26],
      ],
      [0.3, wide * 0.7, wide, 0.6],
      [color],
    );
  return pose;
}

/** The nails of its other hand, from the ground up to over its head. */
export function rakes(pose: Whole): Whole {
  const pen = slagPen(pose.glow);
  for (const [i, dx] of [-9, 0, 9].entries())
    for (const [wide, color] of [
      [3.6, LAVA[2]],
      [1.6, LAVA[4]],
    ] as const)
      pen.tube(
        [
          [58 + dx, -12 + i * 3],
          [84 + dx, -44],
          [66 + dx, -100 + i * 5],
        ],
        [0.3, wide, 0.4],
        [color],
      );
  return pose;
}

/** Its last pose, with its heart out. */
export const STATUE: Slag = { heat: 0.42, open: 0.8, jaw: 0.6, lean: 0.5, up: -3, claw: 0.25, cool: 1, eyes: INK };

/** Of each piece of the statue: how big, how long until it starts to fall and how high the heap is there. */
const PIECE = 13;
const heap = (x: number): number => 27 * Math.sqrt(Math.max(0, 1 - ((x - 2) / 66) ** 2));

/** The statue falls apart. `t` goes from 0 to 1, when all of it is a heap. */
export function crumbles(t: number): Pose {
  const { body } = colossus(STATUE);
  const { width, height } = SIZE;
  const out = new Sketch(width, height);
  type Piece = { at: P; to: P; pixels: [number, number, Color][] };
  const pieces = new Map<string, Piece>();
  body.pixels.forEach((color, i) => {
    if (!color) return;
    const [px, py] = [i % width, Math.floor(i / width)];
    const { sx, sy, id } = cell(px, py, PIECE, 91);
    const key = `${sx} ${sy}`;
    let piece = pieces.get(key);
    if (!piece) {
      const x = sx - FEET.x,
        up = FEET.y - sy;
      const goes = x * 0.18 + (id - 0.5) * 40 * clamp(up / 90);
      const lands = Math.min(up, heap(x + goes) * dice(sx, sy, 5));
      const own = clamp((t - (1 - clamp(up / 120)) * 0.12 - id * 0.22) / 0.62);
      pieces.set(key, (piece = { at: [goes * own, (up - lands) * own * own], to: [sx, sy], pixels: [] }));
    }
    piece.pixels.push([px, py, color]);
  });
  // Those that are lower go in front.
  for (const { at, pixels } of [...pieces.values()].toSorted((a, b) => a.to[1] + a.at[1] - b.to[1] - b.at[1]))
    for (const [x, y, color] of pixels) out.dot(Math.round(x + at[0]), Math.round(y + at[1]), color);
  // Dust that comes up from the foot of it.
  const pen = new Pen(width, height, FEET.x, FEET.y, 1, out);
  if (t > 0.35)
    for (let i = 0; i < 16; i++) {
      const own = clamp((t - 0.35) / 0.65);
      const r = 7 * Math.sin(Math.min(1, own * 1.1) * Math.PI) * (0.5 + dice(i, 31) * 0.8);
      if (r < 0.8) continue;
      const side = (i / 15 - 0.5) * 2;
      pen.ball(side * (48 + own * 26), -4 - own * 14 * dice(i, 32), r * 1.3, r, RAMPS.ash.slice(2, 5));
    }
  return { ground: shade(1 - t * 0.25), body: out };
}
const shade = (size: number): Sketch =>
  shadow(new Sketch(SIZE.width, SIZE.height), FEET.x - 2, FEET.y - 2, 51 * size, 13);

/** What is left: a heap with a bit of warmth in it, and what grows there. `grown`: from 0 to 1. */
export function garden(grown: number, warm: number): Pose {
  const pose = crumbles(1);
  const body = pose.body!,
    glow = new Sketch(SIZE.width, SIZE.height);
  const pen = new Pen(SIZE.width, SIZE.height, FEET.x, FEET.y, 1, body);
  const top = -heap(2) + 2;
  if (warm > 0)
    for (const [dx, dy, long] of [
      [-6, -1, 5],
      [1, 2, 6],
      [4, -4, 4],
    ] as const)
      glow.rect(FEET.x + 2 + dx, FEET.y + top + dy, Math.max(1, long * warm), 1, LAVA[warm > 0.5 ? 3 : 2]);
  for (let i = 0; i < 9; i++) {
    const own = clamp((grown - dice(i, 51) * 0.45) / 0.55);
    if (own <= 0) continue;
    const x = Math.round((i / 8 - 0.5) * 94),
      y = Math.round(-heap(x) * (0.35 + dice(i, 53) * 0.55));
    const tall = Math.round((5 + dice(i, 52) * 9) * own);
    pen.tube(
      [
        [x, y],
        [x + 1, y - tall * 0.6],
        [x + (i % 2 ? 2 : -2), y - tall],
      ],
      [0.9, 0.7],
      [LEAF[2]],
      { edge: LEAF[0] },
    );
    if (own > 0.4)
      pen
        .ball(x + 3, y - tall * 0.45, 3 * own, 1.6 * own, [LEAF[3]])
        .ball(x - 3, y - tall * 0.6, 2.6 * own, 1.5 * own, [LEAF[2]]);
    if (own > 0.6)
      blossom(
        body,
        FEET.x + x + (i % 2 ? 2 : -2),
        FEET.y + y - tall,
        own * 1.15,
        PETALS[(['gold', 'pink', 'white'] as const)[i % 3]],
      );
  }
  return { ground: pose.ground, body, glow };
}

/** The blow that puts it out: all its light comes out at once. */
export function bang(pose: Whole): Halves {
  const { x, y } = FEET;
  const glow = pose.body.add(pose.glow).repaint(() => SIGNS.flash);
  return { ground: pose.ground, glow: rays(glow, x + 13, y - 42) };
}
function rays(sketch: Sketch, x: number, y: number): Sketch {
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2,
      long = (i % 2 ? 84 : 62) * (Math.sin(a) > 0 ? 0.55 : 1);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    sketch.poly(
      [
        [x - s * 7, y + c * 7],
        [x + c * long, y + s * long * 0.8],
        [x + s * 7, y - c * 7],
      ],
      SIGNS.flash,
    );
  }
  return sketch;
}
