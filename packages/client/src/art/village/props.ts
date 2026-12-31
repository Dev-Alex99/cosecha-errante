import { INK, RAMPS, type Ramp } from '../palette.ts';
import { wave } from '../parts.ts';
import { Pen, cell, clamp, lerp, type P } from './pen.ts';
import { beam } from './walls.ts';

// What comes back to the village with its people: the water of the fountain, a cart, a stall, hens and little flags.

const { ash: ASH, stream: WATER, spring: MOSS, blossom: PINK, root: WOOD, linen: LINEN, woods: WOODS } = RAMPS;

/** A round wall of stones, seen a bit from above. */
function ring(pen: Pen, dy: number, rx: number, ry: number, tall: number): void {
  pen.paint(
    [-rx, dy - ry - tall, rx, dy + ry],
    (x, y) => {
      const n = x / rx;
      if (Math.abs(n) > 1) return null;
      const sag = Math.sqrt(1 - n * n) * ry;
      if (y > dy + sag || y < dy - tall - sag) return null;
      if (y < dy - tall + sag) return ASH[3];
      const { id, gap } = cell(Math.asin(n) * rx + 90, (y - sag) * 1.4 + 90, 7, 4);
      return gap < 1 ? ASH[0] : ASH[clamp(Math.floor((0.55 - n * 0.4 + (id - 0.5) * 0.3) * 4), 0, 3)];
    },
    INK,
  );
}

/** The heart that the first ones carved, with the water that comes out of it. `t`: how far it is into its loop. */
export function running(width: number, height: number, ox: number, oy: number, t: number): Pen {
  const pen = new Pen(width, height, ox, oy);
  ring(pen, 0, 25, 9.5, 7);
  pen.ball(0, -7, 21.5, 7.4, [WATER[0]]).ball(0, -6, 20, 6.2, [WATER[1]]);
  for (const [x, y, w, late] of [
    [-13, -7, 7, 0],
    [4, -3, 9, 0.35],
    [9, -9, 5, 0.6],
    [-7, -2, 5, 0.8],
  ] as const)
    pen.rect(x + Math.round(wave(t + late)), y, w - Math.round(1 + wave(t + late + 0.2)), 1, WATER[3]);
  ring(pen, -9, 6, 2.4, 9);
  ring(pen, -19, 13, 4.4, 3);
  pen.ball(0, -22, 10.5, 3, [WATER[2]]);
  for (const [x, y, r] of [
    [-4, -33, 5.4],
    [4, -33, 5.2],
    [0, -28, 5.6],
  ] as const)
    pen.ball(x, y, r, r, RAMPS.heart.slice(1), x === -4 ? { edge: INK } : {});
  pen.tube(
    [
      [0, -37],
      [5, -43],
    ],
    [1.6, 0.8],
    RAMPS.leaf,
    { edge: INK },
  );
  // Each thread falls with a gap that goes down, and splashes where it lands.
  for (const [i, x] of [-13, -6, 7, 13].entries()) {
    pen.tube(
      [
        [x * 0.95, -19],
        [x * 1.05, -13],
        [x * 1.12, -6],
      ],
      [1, 0.8],
      [WATER[3]],
    );
    const at = (t + i * 0.29) % 1;
    pen.rect(x * lerp(0.95, 1.12, at) - 1, -19 + at * 12, 2, 3, WATER[2]);
    pen.ball(x * 1.14, -4.5, 1.6 + at * 2, 0.8 + at * 0.5, [at < 0.6 ? LINEN[4] : WATER[3]]);
  }
  for (let i = 0; i < 3; i++) pen.ball(-24 + i * 6, 6 + Math.sin(i) * 3, 3, 2, MOSS.slice(1, 4));
  for (let i = 0; i < 9; i++)
    pen.rect(-22 + i * 5.4, 7 + Math.sin(i * 2) * 2 - Math.abs(i - 4) * 1.1, 2, 2, PINK[3 + (i % 2)]);
  return pen.contour();
}

export const PROP_SIZE = { width: 80, height: 74 };
export const PROP_FEET = { x: 40, y: 56 };
const prop = (): Pen => new Pen(PROP_SIZE.width, PROP_SIZE.height, PROP_FEET.x, PROP_FEET.y);
const under = (dx: number, rx: number, ry: number): Pen => prop().ball(dx, 0, rx, ry, [WOODS[0]]);

export function cart(): { body: Pen; ground: Pen } {
  const pen = prop();
  for (const [i, [dx, dy]] of (
    [
      [-9, -17],
      [0, -19],
      [9, -17],
      [-4, -23],
      [6, -23],
    ] as const
  ).entries())
    pen.ball(dx, dy, 6, 5, (i % 2 ? RAMPS.pumpkin : RAMPS.corn).slice(1), { edge: INK });
  pen
    .poly(
      [
        [-19, -17],
        [19, -17],
        [16, -5],
        [-16, -5],
      ],
      WOOD[2],
      { edge: INK },
    )
    .poly(
      [
        [-19, -17],
        [19, -17],
        [18, -14],
        [-18, -14],
      ],
      WOOD[3],
    )
    .rect(-17, -10, 34, 1, WOOD[1])
    .tube(
      [
        [17, -8],
        [33, -4],
      ],
      [1.1],
      WOOD.slice(1),
      { edge: INK },
    );
  for (const dx of [-10, 9])
    pen.ball(dx, -3, 6, 6, [WOOD[1]], { edge: INK }).ball(dx, -3, 4, 4, [WOOD[3]]).ball(dx, -3, 1.4, 1.4, [WOOD[0]]);
  return { body: pen.contour(), ground: under(4, 28, 7) };
}

export function stall(): { body: Pen; ground: Pen } {
  const pen = prop();
  for (const dx of [-19, 19]) beam(pen, [dx, 0], [dx, -34], 1.2);
  pen.rect(-21, -13, 42, 14, WOOD[2]);
  for (let x = -21; x < 21; x += 6) pen.rect(x, -12, 1, 13, WOOD[1]);
  pen.rect(-22, -15, 44, 3, WOOD[3]).rect(-22, -12, 44, 1, INK);
  const crops: readonly Ramp[] = [RAMPS.chili.slice(2), RAMPS.corn.slice(2), RAMPS.pumpkin.slice(2)];
  for (const [i, dx] of [-16, -10, -3, 3, 10, 16].entries()) pen.ball(dx, -17, 3.4, 3, crops[i >> 1], { edge: INK });
  for (let i = 0; i < 6; i++) {
    const l = -24 + i * 8;
    const corners = [
      [l + 3, -42],
      [l + 9, -42],
      [l + 8, -28],
      [l, -28],
    ] as const;
    pen
      .poly(
        corners.map(([x, y]): P => [clamp(x, -24, 24), y]),
        i % 2 ? LINEN[4] : RAMPS.heart[2],
        { edge: INK },
      )
      .ball(l + 4, -28, 4, 2.6, [i % 2 ? LINEN[3] : RAMPS.heart[1]]);
  }
  return { body: pen.contour(), ground: under(5, 27, 8) };
}

export const HEN_SIZE = { width: 24, height: 22 };
export const HEN_FEET = { x: 12, y: 17 };
/** `down`: how far its beak is on its way to the ground. `step`: which foot goes first, or none. */
export function hen(down: number, step = 0): { body: Pen; ground: Pen } {
  const make = (): Pen => new Pen(HEN_SIZE.width, HEN_SIZE.height, HEN_FEET.x, HEN_FEET.y);
  const pen = make();
  for (const [i, x] of [-1, 2].entries())
    pen.tube(
      [
        [x, -2],
        [x + (i === 0 ? step : -step), 0],
      ],
      [0.5],
      [RAMPS.straw[2]],
    );
  const [hx, hy] = [lerp(4, 6, down), lerp(-8, -3, down)];
  pen
    .ball(0, -4.5, 4.4, 3.2, LINEN.slice(2))
    .ball(hx, hy, 2.2, 2.4, LINEN.slice(3))
    .tube(
      [
        [-3, -5],
        [-7, -9],
      ],
      [2, 0.6],
      [LINEN[3]],
    )
    .rect(hx, hy - 3, 2, 1, RAMPS.heart[2])
    .rect(hx + 2.2, hy, 1, 1, RAMPS.straw[2])
    .dot(hx + 0.6, hy - 0.5, INK);
  return { body: pen.contour(), ground: make().ball(0, 0, 5, 1.8, [WOODS[0]]) };
}

/** Little flags from one roof to another. `wind` moves them. The first point is the origin. */
export function bunting(
  [dx, dy]: P,
  low: number,
  many: number,
  wind: number,
  size: { width: number; height: number },
): Pen {
  const colors = [RAMPS.heart[2], RAMPS.straw[3], WATER[2], LINEN[4], PINK[2]];
  const pen = new Pen(size.width, size.height, 2, 40);
  const at = (t: number): P => [dx * t, dy * t + Math.sin(t * Math.PI) * (low + wind)];
  for (let i = 0; i <= 240; i++) pen.dot(...at(i / 240), INK);
  for (let i = 1; i < many; i++) {
    const [x, y] = at(i / many).map(Math.round),
      color = colors[i % colors.length],
      blown = Math.round(wind * Math.sin(i * 2.1));
    for (let row = 0; row < 6; row++) {
      const half = 3 - (row >> 1),
        shift = row > 2 ? blown : 0;
      pen.rect(x - half + shift, y + 1 + row, half * 2 + 1, 1, INK);
      if (half > 1) pen.rect(x - half + 1 + shift, y + 1 + row, half * 2 - 1, 1, color);
    }
  }
  return pen;
}
