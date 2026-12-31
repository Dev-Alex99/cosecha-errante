import { ARENA_RX, ARENA_RY, HILL, WAY } from '@ce/shared';
import { INK, RAMPS, SHADOW, type Color } from '../palette.ts';
import { BACK } from './hill.ts';
import { Pen, clamp, dice, noise, type P } from './pen.ts';
import { beam } from './walls.ts';

// The way between the two beasts, in the units of the world: boards over two of the roots of the one that has just lain
// down, with one end over the edge of its shell and the other one at the gate of the village.

const { root: WOOD, spring: MOSS, blossom: PINK, linen: LINEN, straw: STRAW } = RAMPS;

/** Where the drawing starts, and its size. */
export const LEFT = 232,
  TOP = -14;
export const SIZE = { width: 268, height: 148 };
/** How wide a board is, with the gap to the next one. The game lays them one by one, and cuts the drawing there. */
export const BOARD = 8;

const long = WAY.to.x - WAY.from.x;
/** The middle of the way there, and how far its boards go to each side: a bit more than anybody can walk. */
const middle = (x: number): number => WAY.from.y + (WAY.to.y - WAY.from.y) * clamp((x - WAY.from.x) / long);
const reach = (x: number): number => {
  const near = Math.min(x - WAY.from.x, WAY.to.x - 20 - x);
  return WAY.side + 1 + WAY.mouth.wider * clamp(1 - near / WAY.mouth.long) ** 1.4;
};
const blank = (): Pen => new Pen(SIZE.width, SIZE.height, -LEFT, -TOP);

/** The boards go up to a bit inside the shell on one side, and up to the ring of the hill on the other. */
const isOver = (x: number, y: number): boolean =>
  Math.hypot(x / (ARENA_RX - 12), y / (ARENA_RY - 12)) > 1 &&
  Math.hypot((x - HILL.x) / (BACK.rx + 4), (y - HILL.y) / (BACK.ry + 4)) > 1;

function planks(): Pen {
  const pen = blank();
  const thick = 5;
  pen.paint([LEFT, TOP, LEFT + SIZE.width, TOP + SIZE.height], (x, y) => {
    const id = Math.floor((x - LEFT) / BOARD),
      across = Math.floor(x - LEFT) % BOARD;
    const half = reach(LEFT + (id + 0.5) * BOARD) + (dice(id, 3) - 0.5) * 5,
      mid = middle(x) + (dice(id, 5) - 0.5) * 3,
      down = y - mid;
    if (x < LEFT + 2 * BOARD || down < -half || !isOver(x, Math.min(y, mid + half))) return null;
    if (down > half) {
      const under = down - half;
      // Over the grass of the shell there is nothing under them.
      if (x < ARENA_RX - 40 && under > thick) return null;
      if (under < thick) return across === BOARD - 1 || under > thick - 1 ? INK : WOOD[across < 1 ? 1 : 0];
      // The posts that hold it, and what it throws on the water and on the grass.
      if (id % 4 === 1 && across > 1 && across < 6 && under < 15 && x > ARENA_RX + 8 && x < WAY.to.x - 38)
        return under > 14 || across === 2 || across === 5 ? INK : WOOD[across === 3 ? 2 : 1];
      return under < 12 ? SHADOW : null;
    }
    if (across === BOARD - 1 || down < 1 - half) return INK;
    if (across === 0 || down < 2.2 - half) return WOOD[3];
    // Two nails at each end, and the grain of the wood.
    if ((across === 2 || across === 5) && Math.abs(Math.abs(down) - half + 5) < 0.6) return INK;
    const grain = noise(id * 40 + across * 3, y + 200, 7) + (dice(id, 9) - 0.5) * 0.5;
    if (grain > 0.97) return MOSS[2];
    return WOOD[grain > 0.24 ? 2 : 1];
  });
  return pen;
}

/** One of the two roots along the edges: `side` is -1 for the one above. */
function root(pen: Pen, side: 1 | -1): void {
  const at = (x: number): P => [
    x,
    middle(x) + side * (reach(x) + 1.5) + Math.sin(x * 0.09 + side) * 2 + (side > 0 ? 1 : 0),
  ];
  const points: P[] = [];
  for (let x = 264; x <= 484; x += 11) points.push(at(x));
  // It comes out of the grass of the shell, in several toes.
  const [x0, y0] = points[0];
  for (const [dx, dy, r] of [
    [-24, side * 4, 1.2],
    [-17, side * 13, 1.1],
    [-20, -side * 7, 1],
  ] as const)
    pen.tube(
      [
        [x0 + dx, y0 + dy],
        [x0 + dx / 2, y0 + dy * 0.3],
        [x0 + 4, y0],
      ],
      [r, 3],
      WOOD.slice(1),
      { edge: INK },
    );
  pen.tube(points, [4.4, 3.4, 2.6], WOOD.slice(1), { edge: INK });
  // Leaves, and flowers as those of its shell.
  for (let i = 0; i < 26; i++) {
    const [x, y] = at(268 + i * 8.3);
    const luck = dice(i, 21 + side);
    if (luck < 0.45) pen.ball(x, y - 2, 3.4, 2.2, MOSS.slice(1, 4), { edge: MOSS[0] });
    if (luck < 0.16 || luck > 0.86) {
      const color: Color = PINK[luck < 0.1 ? 3 : 2];
      pen.rect(x - 1, y - 4, 3, 2, color).dot(x, y - 4, LINEN[4]);
    }
  }
}

/** The boards by themselves, and the roots that hold them, which go ahead. */
export function walkway(): { boards: Pen; roots: Pen } {
  const roots = blank();
  root(roots, -1);
  root(roots, 1);
  return { boards: planks(), roots };
}

export const GATE_SIZE = { width: 60, height: 70 };
export const GATE_FEET = { x: 30, y: 60 };
/** One post with its leaf, open towards the village, and a lamp on top. `lit`: there is light in it. */
export function gate(lit: boolean): { body: Pen; glow: Pen } {
  const pen = new Pen(GATE_SIZE.width, GATE_SIZE.height, GATE_FEET.x, GATE_FEET.y);
  // The leaf: three boards and the one that crosses them, seen almost from its edge.
  for (const [i, x] of [5, 11, 17].entries()) {
    const top = -22 + i * 1.5;
    pen.poly(
      [
        [x, top],
        [x + 3, top - 3],
        [x + 6, top],
        [x + 6, -1 + i],
        [x, -1 + i],
      ],
      WOOD[i % 2 ? 3 : 2],
      { edge: INK },
    );
  }
  pen.tube(
    [
      [4, -6],
      [22, -15],
    ],
    [1.3],
    WOOD.slice(1),
    { edge: INK },
  );
  beam(pen, [0, 2], [0, -34], 3);
  pen.rect(-5, -37, 11, 3, WOOD[3]).ball(-3, 1, 5, 2.4, MOSS.slice(1, 4)).ball(4, 1, 3, 2, MOSS.slice(1, 4));
  // The lamp.
  pen
    .rect(-4, -47, 9, 10, INK)
    .rect(-3, -46, 7, 8, lit ? STRAW[3] : LINEN[2])
    .poly(
      [
        [-7, -46],
        [0.5, -52],
        [8, -46],
      ],
      WOOD[1],
      { edge: INK },
    );
  const glow = pen.blank().rect(-3, -46, 7, 8, STRAW[3]).rect(-2, -44, 5, 5, STRAW[4]);
  return { body: pen.contour(), glow };
}
