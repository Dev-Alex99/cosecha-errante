import { INK, RAMPS } from '../palette.ts';
import { type P } from './pen.ts';
import {
  start,
  area,
  box,
  boards,
  plaster,
  stones,
  tiles,
  beam,
  shade,
  window,
  flowers,
  ivy,
  rubble,
  shellOf,
  scaffold,
  barrel,
  thatch,
  type Stage,
  type Built,
} from './walls.ts';

const {
  ash: ASH,
  root: WOOD,
  straw: STRAW,
  linen: LINEN,
  silk: BRICK,
  pumpkin: CLAY,
  blossom: PINK,
  wetSoil: BLACK,
} = RAMPS;

/** The inn: two floors, a roof of orange tiles and more windows with light than anybody. */
export function inn(stage: Stage): Built {
  const b = start();
  const { body: pen, ground } = b;
  const W = 34,
    ONE = 25,
    TWO = 48;
  shade(ground, -W, W, 22);
  if (stage === 'ruin') {
    shellOf(
      b,
      -W,
      W,
      40,
      22,
      (l) => plaster(LINEN.slice(0, 4), l - 0.12, 0, 5),
      (t) => (t < 0.3 ? 0.95 - t * 0.9 : t > 0.8 ? 0.62 : 0.3),
      51,
    );
    for (const [x, h] of [
      [-W + 1, 44],
      [-10, 21],
      [14, 14],
      [W - 1, 30],
    ])
      beam(pen, [x, 0], [x, -h], 1.7);
    beam(pen, [-W, -24], [-8, -22], 1.6);
    beam(pen, [-6, -20], [20, 5], 1.6);
    pen.poly(box(-26, -19, -17, -9), BLACK[0], { edge: WOOD[1] });
    // Its sign still hangs by one of its chains.
    beam(pen, [-W, -38], [-W - 14, -38], 1.2);
    pen.tube(
      [
        [-W - 6, -37],
        [-W - 6, -31],
      ],
      [0.4],
      [ASH[2]],
    );
    area(
      pen,
      [
        [-W - 12, -33],
        [-W - 3, -28],
        [-W - 6, -20],
        [-W - 15, -25],
      ],
      boards(WOOD, 0.35, 4, 4),
    );
    // Tiles, everywhere.
    rubble(pen, 10, 5, 58, 13, CLAY.slice(0, 4), 61);
    ivy(pen, [W, 0], [W - 2, -30], 9, 53);
    ivy(pen, [-24, -40], [-W, -44], 5, 57);
    return b;
  }
  if (stage === 'half') {
    shellOf(
      b,
      -W,
      W,
      ONE,
      22,
      (l) => plaster(LINEN, l, 0, 5),
      () => 1,
      51,
    );
  }
  const done = stage === 'done';
  if (done) {
    area(pen, box(-W + 1, -ONE, W - 1, 0), stones([ASH[0], ASH[1], ASH[2], LINEN[2], LINEN[3]], 0.45, 8, 7));
    area(pen, box(-W - 2, -TWO, W + 2, -ONE + 1), plaster(LINEN, 0.55, -ONE, 5));
    // Beams between plaster.
    for (const x of [-W - 1, -13, 13, W + 1]) beam(pen, [x, -ONE], [x, -TWO], 1.4);
    for (const y of [-ONE, -TWO + 1]) beam(pen, [-W - 2, y], [W + 2, y], 1.5);
    for (const [x0, x1] of [
      [-W, -26],
      [W, 26],
    ])
      pen.tube(
        [
          [x0, -ONE - 2],
          [x1, -TWO + 2],
        ],
        [1.1],
        [WOOD[2]],
      );
    const roof: P[] = [
      [-W - 8, -TWO + 5],
      [-W + 4, -TWO - 25],
      [W - 4, -TWO - 25],
      [W + 8, -TWO + 5],
    ];
    area(pen, box(-26, -92, -17, -66), stones([ASH[0], ASH[1], BRICK[0], BRICK[1]], 0.4, 9, 6));
    for (let i = 4; i >= 0; i--)
      pen.ball(-21 - i * 3 + Math.sin(i * 2) * 2, -97 - i * 6, 2.6 + i, 2.3 + i * 0.9, [LINEN[2], LINEN[3], LINEN[4]]);
    area(pen, roof, tiles(CLAY, 0.42, 6));
    beam(pen, [-W + 3, -TWO - 25], [W - 3, -TWO - 25], 1.6, CLAY.slice(1, 4));
    pen.poly(box(-W - 2, -TWO + 5, W + 2, -TWO + 7), LINEN[1]);
    // The room at the top is the best one.
    area(
      pen,
      [
        [-8, -TWO - 1],
        [-8, -TWO - 14],
        [0, -TWO - 22],
        [8, -TWO - 14],
        [8, -TWO - 1],
      ],
      plaster(LINEN, 0.55, 0, 2),
    );
    for (const s of [-1, 1])
      pen.tube(
        [
          [0, -TWO - 24],
          [s * 11, -TWO - 11],
        ],
        [2],
        CLAY.slice(1),
        { edge: INK },
      );
    window(b, 0, -TWO - 9, 7, 8);
    for (const x of [-22, 22]) {
      window(b, x, -TWO + 11, 9, 9);
      flowers(pen, x, -TWO + 17.5, 12, x < 0 ? PINK : STRAW);
    }
    window(b, 0, -TWO + 11, 9, 9);
    flowers(pen, 0, -TWO + 17.5, 12, RAMPS.linen);
    window(b, -22, -12, 11, 9);
    // The door, with a step and an awning.
    pen.poly(
      [
        [8, 0],
        [8, -15],
        [12, -20],
        [20, -20],
        [24, -15],
        [24, 0],
      ],
      WOOD[3],
      { edge: INK },
    );
    area(
      pen,
      [
        [10, 0],
        [10, -14],
        [13, -18],
        [19, -18],
        [22, -14],
        [22, 0],
      ],
      boards(BRICK, 0.5, 3, 4),
      undefined,
    );
    pen.rect(20, -8, 2, 2, STRAW[4]).poly(box(6, 0, 26, 3), ASH[3], { edge: INK });
  } else {
    // The first floor is up; of the second there are the posts.
    for (const x of [-W + 1, -13, 13, W - 1]) beam(pen, [x, 0], [x, -TWO - 2], 1.6);
    beam(pen, [-W, -ONE], [W, -ONE], 1.7);
    beam(pen, [-W, -TWO], [W, -TWO], 1.7);
    beam(pen, [-W + 1, -TWO], [-W + 16, -TWO - 22], 1.5);
    beam(pen, [W - 1, -TWO], [W - 16, -TWO - 22], 1.5);
    beam(pen, [-W + 14, -TWO - 22], [W - 14, -TWO - 22], 1.6);
    window(b, -22, -12, 10, 9, false);
    pen.poly(
      [
        [8, 0],
        [8, -15],
        [12, -20],
        [20, -20],
        [24, -15],
        [24, 0],
      ],
      BLACK[0],
      { edge: WOOD[3] },
    );
    scaffold(pen, -W - 6, W + 6, 44, 23);
    for (let i = 0; i < 4; i++) pen.poly(box(-W - 26, -2 - i * 3, -W - 9, -i * 3), CLAY[1 + (i % 3)], { edge: INK });
    return b;
  }
  // The sign, with a bed and a light.
  beam(pen, [-W - 2, -38], [-W - 17, -38], 1.2);
  pen
    .tube(
      [
        [-W - 14, -37],
        [-W - 14, -33],
      ],
      [0.4],
      [ASH[2]],
    )
    .tube(
      [
        [-W - 6, -37],
        [-W - 6, -33],
      ],
      [0.4],
      [ASH[2]],
    );
  area(pen, box(-W - 18, -33, -W - 2, -22), boards(WOOD.slice(1), 0.5, 4, 8));
  pen
    .rect(-W - 15, -27, 10, 2, LINEN[4])
    .rect(-W - 15, -29, 1, 5, LINEN[3])
    .rect(-W - 13, -28, 3, 1, PINK[3]);
  barrel(pen, 31, 5);
  barrel(pen, 40, 2);
  return b;
}

/** With its first level: the ground floor, under a low roof that is half straw, and its sign up again. */
export function innFirst(): Built {
  const b = start(),
    { body: pen, ground } = b,
    W = 34,
    ONE = 25;
  shade(ground, -W, W, 22);
  area(pen, box(-W + 1, -ONE, W - 1, 0), stones([ASH[0], ASH[1], ASH[2], LINEN[2], LINEN[3]], 0.45, 8, 7));
  area(pen, box(-26, -62, -17, -40), stones([ASH[0], ASH[1], BRICK[0], BRICK[1]], 0.4, 9, 6));
  for (let i = 3; i >= 0; i--)
    pen.ball(-21 - i * 3, -67 - i * 6, 2.4 + i, 2.1 + i * 0.9, [LINEN[2], LINEN[3], LINEN[4]]);
  area(
    pen,
    [
      [-W - 7, -ONE + 4],
      [-W + 5, -ONE - 22],
      [W - 5, -ONE - 22],
      [W + 7, -ONE + 4],
    ],
    tiles(CLAY, 0.42, 6),
  );
  // What is left to cover, with straw and a board.
  area(
    pen,
    [
      [6, -ONE - 22],
      [W - 5, -ONE - 22],
      [W + 7, -ONE + 4],
      [14, -ONE + 4],
    ],
    thatch(STRAW.slice(1), 0.45, 3),
  );
  beam(pen, [-W + 4, -ONE - 22], [W - 4, -ONE - 22], 1.6, CLAY.slice(1, 4));
  window(b, -21, -12, 12, 10);
  flowers(pen, -21, -5, 14, PINK);
  pen.poly(
    [
      [8, 0],
      [8, -15],
      [12, -20],
      [20, -20],
      [24, -15],
      [24, 0],
    ],
    WOOD[3],
    { edge: INK },
  );
  area(
    pen,
    [
      [10, 0],
      [10, -14],
      [13, -18],
      [19, -18],
      [22, -14],
      [22, 0],
    ],
    boards(BRICK, 0.5, 3, 4),
    undefined,
  );
  pen.rect(20, -8, 2, 2, STRAW[4]).poly(box(6, 0, 26, 3), ASH[3], { edge: INK });
  beam(pen, [-W - 14, 2], [-W - 14, -38], 1.2);
  beam(pen, [-W - 2, -36], [-W - 18, -36], 1.2);
  area(pen, box(-W - 12, -33, -W + 2, -22), boards(WOOD.slice(1), 0.5, 4, 8));
  pen
    .rect(-W - 9, -27, 9, 2, LINEN[4])
    .rect(-W - 9, -29, 1, 5, LINEN[3])
    .rect(-W - 7, -28, 3, 1, PINK[3]);
  barrel(pen, 40, 3);
  return b;
}
