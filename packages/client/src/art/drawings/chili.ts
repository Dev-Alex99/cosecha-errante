import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, endsOf, heap, lid, turned, type Growing } from '../plants.ts';
import type { Sketch } from '../sketch.ts';

// A low round bush whose fruit points upwards, like flames. What the player breathes is in flame.ts.

const { leaf: LEAF, chili: HOT, linen: LINEN, soil: SOIL } = RAMPS;

/** From where its stalk is to its tip. */
function pod(on: Sketch, x: number, y: number, dx: number, dy: number, edge = true): void {
  on.tube(
    [
      [x, y],
      [x + dx * 0.35, y + dy * 0.65],
      [x + dx, y + dy],
    ],
    [2.3, 1.9, 0.5],
    HOT,
    edge ? { edge: INK } : {},
  );
}

function seed(sunk: number): Pose {
  const body = heap(blank(), 6);
  // Flat and pale, two of them.
  body.ball(X - 1.5, Y - 4 + sunk, 2.2, 1.6, LINEN.slice(1), { edge: INK, turn: 0.1 });
  body.ball(X + 2, Y - 3.5 + sunk, 2, 1.5, LINEN.slice(1), { edge: INK, turn: -0.12 });
  for (const [x, y] of [
    [-5, -1],
    [-4, 0],
    [4, -1],
  ])
    body.dot(X + x, Y + y - 0.5, SOIL[0]);
  return { ground: shadow(blank(), X, Y, 7), body };
}

/** Two round leaves on a reddish stalk. */
function sprout(lean: number): Pose {
  const body = heap(blank(), 4.5);
  body.tube(
    [
      [X, Y - 2],
      [X + lean * 0.3, Y - 5],
      [X + lean, Y - 8],
    ],
    [0.9, 0.7],
    [HOT[1]],
  );
  for (const side of [-1, 1])
    body.ball(X + lean + side * 3.4, Y - 9 - side * lean * 0.5, 3.4, 2, LEAF.slice(1), {
      edge: INK,
      turn: side * 0.06,
    });
  return { ground: shadow(blank(), X, Y, 6), body };
}

/** Rounded leaves over each other, from the back to the front. */
const TUFTS = [
  [-6, 11, 5, 3.6],
  [6, 11, 5, 3.6],
  [0, 14, 5.4, 4],
  [-8, 6, 4.6, 3.2],
  [8, 6, 4.6, 3.2],
  [0, 8, 6.4, 4.6],
] as const;

function bush(
  on: Sketch,
  size: number,
  { lean = 0, stretch = 1, up = 0, fold = 0 }: Growing,
): (x: number, z: number) => [number, number] {
  const at = (x: number, z: number): [number, number] => [X + x + lean * (z / 14), Y - up - z * stretch];
  on.tube([at(0, 0), at(0, 5)], [1.6, 1.2], RAMPS.stem);
  TUFTS.forEach(([x, z, rx, ry], i) =>
    on.ball(
      ...at(x * size * (1 - fold * 0.12), z * size * (1 - fold * 0.18) + 1),
      rx * size * (1 - fold * 0.14),
      ry * size * stretch,
      i < 3 ? LEAF.slice(0, 4) : LEAF,
      {
        edge: LEAF[0],
        bias: i < 3 ? -0.15 : -0.02,
        turn: (x > 0 ? 1 : -1) * (x === 0 ? 0 : 0.06),
      },
    ),
  );
  return at;
}

function tall(how: Growing): Pose {
  const body = heap(blank(), 5);
  const at = bush(body, 0.78, how);
  // Its flowers, where the fruit will be.
  for (const [x, z] of [
    [-5, 11],
    [4, 13],
    [6, 7],
  ] as const) {
    const [fx, fy] = at(x, z);
    body.ball(fx, fy, 1.7, 1.7, [LINEN[4]], { edge: LEAF[0] }).dot(fx, fy, RAMPS.corn[2]);
  }
  return { ground: shadow(blank(), X, Y, 8), body };
}

/** Where each pod starts and where it points, from the farthest. */
const PODS = [
  [-2, 14, -3, 11],
  [4, 14, 4, 10],
  [-7, 11, -7, 8],
  [8, 10, 7, 8],
  [1, 11, 1, 11],
] as const;

export function ripe(how: Growing = {}, shine?: number): Required<Pose> {
  const { lean = 0, up = 0, eyes = 0, stretch = 1, lids = 0 } = how;
  const body = blank(),
    glow = blank();
  if (up === 0) heap(body, 5.5);
  const at = bush(body, 1, how);
  for (const [x, z, dx, dy] of PODS) {
    const [px, py] = at(x, z);
    pod(body, px, py, dx + lean * 0.7, -dy * stretch);
    body.ball(px, py + 1, 2.4, 1.3, LEAF.slice(1), { edge: LEAF[0] });
    if (eyes > 0) glow.dot(px + dx + lean * 0.7, py - dy * stretch, RAMPS.fire[2]);
  }
  if (eyes > 0) {
    // Its face looks out of the leaves.
    const [x, y] = at(0, 7);
    body.ball(x, y, 6, 3, [INK]);
    for (const side of [-1, 1]) glow.rect(x + side * 2.5 - 1, y - (eyes > 1 ? 1 : 0), 2, eyes, SIGNS.plantEye);
  }
  if (lids > 0) for (const side of [-1, 1]) lid(body, ...at(side * 3.5, 7), lids);
  if (shine !== undefined) star(glow, X + 8 + lean, Y - 17, shine, SIGNS.spark);
  return { ground: shadow(blank(), X, Y, Math.max(4, 11 - up * 0.3)), body, glow };
}

/** It wants to come out: it shakes, looks around and turns the soil over. */
function restless(side: number, eyes: number, frame: number): Pose {
  const { ground, body, glow } = ripe({ lean: side * 2.4, eyes });
  return { ground, body: turned(body, frame, 9), glow };
}

function fruit(up: number, wide: number): Sketch {
  const y = Y - 6 - up,
    one = blank();
  one.tube(
    [
      [X - 2.5, y - 2.5],
      [X + 1, y + 1],
      [X + 4.4 * wide, y + 4.6 / wide],
    ],
    [2.7 * wide, 2.3, 0.7],
    HOT,
  );
  one.ball(X - 3, y - 3.4, 2.6 * wide, 1.5, LEAF.slice(1), { edge: INK, turn: -0.08 });
  return one.rect(X - 4, y - 6, 1, 2, LEAF[2]);
}

export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    dry: film([seed(0), seed(1)], { ticks: [22, 8], loop: true }),
    sprout: film(
      cycle(4, (turn) => sprout(wave(turn) * 1.1)),
      { ticks: 10, loop: true },
    ),
    tall: film(
      cycle(4, (turn) => tall({ lean: wave(turn) * 1.2 })),
      { ticks: 9, loop: true },
    ),
    ripe: film([ripe({ lean: 0 }), ripe({ lean: 1.2 }), ripe({ lean: 0 }, 2), ripe({ lean: -1.2 }, 1)], {
      ticks: 8,
      loop: true,
    }),
    restless: film([restless(-1, 1, 0), restless(1, 2, 1), restless(-0.6, 2, 2), restless(1, 1, 3)], {
      ticks: 3,
      loop: true,
    }),
    ...endsOf({
      ripe,
      bites: [
        [[10, 15, 8]],
        [
          [10, 13, 9],
          [-6, 19, 9],
        ],
        [[0, 17, 13]],
      ],
      fruit,
      ramp: HOT,
      glint: [3, -4],
      late: 'day',
    }),
  },
} satisfies EntityDrawing;
