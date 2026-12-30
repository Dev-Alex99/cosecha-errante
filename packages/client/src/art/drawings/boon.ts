import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { film, star } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The picture of what the team can choose for the shell, on its card and in the row of what it has. As big as those of
// the upgrades.

const SIDE = 18;
const M = SIDE / 2;
const { straw: STRAW, root: WOOD, shell: STONE, soil: SOIL, wetSoil: RICH, wing: WATER, leaf: LEAF } = RAMPS;
const { corn: GRAIN, heart: HEART, skin: WICKER } = RAMPS;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

function sprout(sketch: Sketch, x: number, y: number, tall: number): Sketch {
  sketch.rect(x, y - tall, 1, tall, RAMPS.stem[2]);
  for (const side of [-1, 1])
    sketch.ball(x + 0.5 + side * 1.9, y - tall, 2, 1.2, LEAF.slice(1), { turn: side * -0.08 });
  return sketch;
}

/** Three rows of earth, each one with its sprout. */
const extraBed = blank().rect(1, 9, 16, 8, SOIL[1]).rect(2, 8, 14, 1, SOIL[3]);
for (const y of [10, 13, 16]) extraBed.rect(2, y, 14, 1, SOIL[y === 16 ? 0 : 3]);
for (const x of [3, 8, 13]) sprout(extraBed, x, 9, x === 8 ? 6 : 4);

/** The granary, with its window full. */
const deepBarn = blank()
  .rect(4, 14, 2, 4, WOOD[1])
  .rect(12, 14, 2, 4, WOOD[1])
  .tube(
    [
      [M, 11],
      [M, 9],
    ],
    [5.5],
    WICKER,
  )
  .rect(3, 14, 12, 1, WOOD[2])
  .rect(6, 9, 6, 4, INK)
  .ball(7.7, 11.8, 1.6, 1.6, GRAIN)
  .ball(10.6, 11.8, 1.6, 1.6, RAMPS.pumpkin)
  .poly(
    [
      [0, 8],
      [M, 0],
      [18, 8],
    ],
    STRAW[2],
    { edge: INK },
  );
deepBarn.rect(2, 7, 7, 1, STRAW[3]).rect(5, 4, 4, 1, STRAW[3]).rect(8, 1, 1, 2, STRAW[4]).rect(10, 7, 6, 1, STRAW[1]);

/** A lamp with those who live in it. */
const liveLanterns = blank()
  .rect(6, 3, 6, 1, WOOD[2])
  .rect(8, 1, 2, 2, WOOD[1])
  .rect(5, 4, 8, 1, INK)
  .rect(5, 5, 8, 9, STRAW[2])
  .rect(6, 5, 6, 8, STRAW[3])
  .ball(M, 9.6, 2.4, 3, STRAW.slice(3))
  .rect(4, 14, 10, 2, WOOD[1]);
star(liveLanterns, 2, 6, 1, SIGNS.flash);
star(liveLanterns, 15, 10, 1, SIGNS.flash);
star(liveLanterns, 14, 2, 1, STRAW[3]);

/** The heart inside its roots. */
const strongRoots = blank()
  .ball(6.6, 6, 4, 3.8, HEART)
  .ball(11.4, 6, 4, 3.8, HEART)
  .poly(
    [
      [3.4, 8],
      [14.6, 8],
      [M, 15],
    ],
    HEART[2],
  );
for (const side of [-1, 1])
  strongRoots
    .tube(
      [
        [M + side * 8, 17],
        [M + side * 9, 9],
        [M + side * 1, 11],
      ],
      [2.2, 1.6, 0.8],
      WOOD,
      { edge: INK },
    )
    .tube(
      [
        [M + side * 5, 17],
        [M + side * 4, 13],
        [M - side * 2, 15],
      ],
      [1.8, 0.9],
      WOOD,
      { edge: INK },
    );

const compost = blank()
  .ball(5, 14, 4.5, 3.5, RICH, { bias: 0.15 })
  .ball(13, 14, 4.5, 3.5, RICH, { bias: 0.15 })
  .ball(M, 12.5, 5.5, 4.6, RICH, { bias: 0.15 })
  .rect(4, 13, 2, 1, GRAIN[2])
  .rect(12, 12, 2, 1, RAMPS.pumpkin[3])
  .rect(8, 15, 2, 1, LEAF[3]);
sprout(compost, 8, 9, 6);

const well = blank()
  .rect(2, 5, 2, 8, WOOD[2])
  .rect(14, 5, 2, 8, WOOD[2])
  .rect(M - 0.5, 5, 1, 3, STRAW[3])
  .rect(7, 8, 4, 3, WOOD[1])
  .rect(7, 7, 4, 1, WATER[2])
  .rect(2, 12, 14, 5, STONE[3])
  .rect(2, 12, 14, 1, STONE[5])
  .rect(3, 13, 12, 1, WATER[1])
  .rect(2, 16, 14, 1, STONE[1]);
for (const [x, y] of [
  [6, 14],
  [11, 14],
  [4, 15],
  [9, 15],
  [13, 15],
])
  well.dot(x, y, STONE[1]);
well.poly(
  [
    [0, 5],
    [4, 0],
    [14, 0],
    [18, 5],
  ],
  STRAW[2],
  { edge: INK },
);
well.rect(3, 2, 6, 1, STRAW[3]).rect(1, 4, 8, 1, STRAW[3]).rect(10, 4, 7, 1, STRAW[1]);

const framed = (sketch: Sketch): Sketch => new Sketch(SIDE + 2, SIDE + 2).add(sketch, 1, 1);
const icon = (sketch: Sketch) => film([{ body: framed(sketch) }], { ticks: 1 });
export default {
  pack: 'awakened',
  size: { width: SIDE + 2, height: SIDE + 2 },
  feet: { x: M + 1, y: SIDE + 1 },
  outline: INK,
  clips: {
    extraBed: icon(extraBed),
    deepBarn: icon(deepBarn),
    liveLanterns: icon(liveLanterns),
    strongRoots: icon(strongRoots),
    compost: icon(compost),
    well: icon(well),
  },
} satisfies EntityDrawing;
