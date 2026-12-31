import { INK, RAMPS } from '../palette.ts';
import { rubble, beam } from './walls.ts';
import { Pen, cell, clamp } from './pen.ts';

// What there is at the village besides its buildings.

const { ash: ASH, root: WOOD, spring: MOSS, wetSoil: BLACK, straw: STRAW, leaf: LEAF, linen: LINEN } = RAMPS;

export const FOUNTAIN_SIZE = { width: 120, height: 130 };
export const FOUNTAIN_FEET = { x: 60, y: 100 };

/** Dry, with a cherry tree that came out through it and has not flowered in years. */
export function fountain(): { body: Pen; ground: Pen } {
  const { width, height } = FOUNTAIN_SIZE,
    { x: ox, y: oy } = FOUNTAIN_FEET;
  const pen = new Pen(width, height, ox, oy);
  const [rx, ry, tall] = [25, 9.5, 7];
  pen.paint(
    [-rx, -ry - tall, rx, ry],
    (x, y) => {
      const n = x / rx;
      if (Math.abs(n) > 1) return null;
      const sag = Math.sqrt(1 - n * n) * ry;
      if (y > sag || y < -tall - sag) return null;
      if (y < -tall + sag) return ASH[3];
      const { id, gap } = cell(Math.asin(n) * rx + 90, (y - sag) * 1.4 + 90, 7, 4);
      return gap < 1 ? ASH[0] : ASH[clamp(Math.floor((0.55 - n * 0.4 + (id - 0.5) * 0.3) * 4), 0, 3)];
    },
    INK,
  );
  pen.ball(0, -7, 21, 7, [MOSS[0]]).ball(3, -6, 15, 4.6, [BLACK[1]]);
  pen.tube(
    [
      [2, -5],
      [6, -18],
      [-2, -30],
    ],
    [2.4, 1],
    WOOD,
    { edge: INK },
  );
  pen.tube(
    [
      [4, -18],
      [12, -24],
      [15, -33],
    ],
    [1.3, 0.5],
    WOOD,
    { edge: INK },
  );
  rubble(pen, -20, 6, 26, 5, ASH, 5);
  for (let i = 0; i < 9; i++) pen.ball(-24 + i * 6, 6 + Math.sin(i) * 3, 3, 2, MOSS.slice(1, 4));
  return { body: pen.contour(), ground: pen.blank().ball(5, 3, 30, 12, [RAMPS.woods[0]]) };
}

export const SIGN_SIZE = { width: 40, height: 50 };
export const SIGN_FEET = { x: 20, y: 40 };
/** What will be there, on the board of its sign. */
const ICONS = {
  granary: (pen: Pen) =>
    pen.poly(
      [
        [-5, -14],
        [-5, -19],
        [0, -23],
        [5, -19],
        [5, -14],
      ],
      STRAW[3],
      { edge: WOOD[0] },
    ),
  seedhouse: (pen: Pen) =>
    pen
      .tube(
        [
          [0, -14],
          [0, -19],
        ],
        [0.8],
        [LEAF[3]],
      )
      .ball(-2.6, -20, 2.6, 1.7, [LEAF[3]])
      .ball(2.6, -20.5, 2.6, 1.7, [LEAF[4]]),
  workshop: (pen: Pen) =>
    pen
      .tube(
        [
          [-4, -15],
          [2, -20],
        ],
        [1],
        [STRAW[2]],
      )
      .poly(
        [
          [-1, -24],
          [6, -20],
          [4, -17],
          [-3, -21],
        ],
        ASH[4],
        { edge: WOOD[0] },
      ),
  inn: (pen: Pen) =>
    pen
      .poly(
        [
          [-6, -15],
          [-6, -21],
          [-4, -21],
          [-4, -18],
          [6, -18],
          [6, -15],
        ],
        LINEN[4],
      )
      .poly(
        [
          [-3, -20],
          [1, -20],
          [1, -18],
          [-3, -18],
        ],
        RAMPS.blossom[2],
      ),
  lookout: (pen: Pen) =>
    pen.tube(
      [
        [-4, -15],
        [4, -21],
      ],
      [1.2, 2.4],
      [STRAW[3]],
      { edge: WOOD[0] },
    ),
} as const satisfies Record<string, (pen: Pen) => Pen>;

/** A board on a post, in front of what waits for somebody to build it. */
export function sign(of: keyof typeof ICONS): Pen {
  const pen = new Pen(SIGN_SIZE.width, SIGN_SIZE.height, SIGN_FEET.x, SIGN_FEET.y);
  beam(pen, [0, 3], [0, -14], 1.3);
  pen
    .poly(
      [
        [-9, -26],
        [9, -27],
        [9, -12],
        [-9, -11],
      ],
      WOOD[2],
      { edge: INK },
    )
    .poly(
      [
        [-8, -25],
        [8, -26],
        [8, -24],
        [-8, -23],
      ],
      WOOD[3],
    );
  return ICONS[of](pen).contour();
}
