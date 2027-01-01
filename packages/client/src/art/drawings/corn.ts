import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, endsOf, heap, lid, turned, type Growing } from '../plants.ts';
import type { Sketch } from '../sketch.ts';

// The plant and what is picked up from it. Its shots are in kernel.ts.

const { leaf: LEAF, corn: GRAIN, soil: SOIL, silk: SILK } = RAMPS;

/** A seed on its heap, waiting for water: the soil around it is cracked. */
function seed(sunk: number): Pose {
  const body = heap(blank(), 6);
  body.ball(X, Y - 4 + sunk, 2, 2.4, GRAIN, { edge: INK, turn: 0.08 });
  for (const [x, y] of [
    [-4, -1],
    [-3, 0],
    [3, -2],
    [4, -1],
  ])
    body.dot(X + x, Y + y - 0.5, SOIL[0]);
  return { ground: shadow(blank(), X, Y, 7), body };
}

function sprout(lean: number): Pose {
  const body = heap(blank(), 4.5);
  const top = { x: X + lean, y: Y - 8 };
  body.tube(
    [
      [X, Y - 2],
      [X + lean * 0.3, Y - 5],
      [top.x, top.y],
    ],
    [0.9, 0.7],
    LEAF.slice(1, 4),
  );
  body.tube(
    [
      [top.x, top.y],
      [top.x - 3, top.y - 3.5],
      [top.x - 6 + lean * 0.4, top.y - 0.5],
    ],
    [1, 1.7, 0.5],
    LEAF,
  );
  body.tube(
    [
      [top.x, top.y],
      [top.x + 3, top.y - 4.5],
      [top.x + 6.5 + lean * 0.4, top.y - 2],
    ],
    [1, 1.7, 0.5],
    LEAF,
    {
      edge: INK,
      bias: 0.12,
    },
  );
  return { ground: shadow(blank(), X, Y, 6), body };
}

/** Its leaves, from the lowest: the side, how high they leave the stalk and how long they are. */
const BLADES = [
  [-1, 3, 9],
  [1, 5, 10],
  [-1, 9, 9],
  [1, 12, 8],
] as const;

function stalk(
  on: Sketch,
  tall: number,
  blades: number,
  { lean = 0, stretch = 1, up = 0, fold = 0 }: Growing,
): { x: number; y: number } {
  const foot = Y - up,
    high = tall * stretch;
  /** The stalk bends more the higher it is. */
  const at = (z: number): { x: number; y: number } => ({ x: X + lean * (z / tall) ** 2, y: foot - z * stretch });
  on.tube(
    [
      [X, foot],
      [X, foot - high * 0.5],
      [X + lean, foot - high],
    ],
    [1.5, 1],
    LEAF.slice(1, 4),
  );
  for (const [side, z, long] of BLADES.slice(0, blades)) {
    const from = at(z),
      late = lean * 0.6 * side;
    on.tube(
      [
        [from.x, from.y],
        [from.x + side * long * (0.6 - fold * 0.15), from.y - 7 + late * 0.4 + fold * 5],
        [from.x + side * long * (1 - Math.abs(fold) * 0.35), from.y - 0.5 + late + fold * 5],
      ],
      [1.2, 1.9, 0.5],
      side < 0 ? LEAF.slice(1) : LEAF.slice(0, 4),
      { edge: INK },
    );
  }
  return at(tall);
}

function tall(how: Growing): Pose {
  const body = heap(blank(), 5);
  const top = stalk(body, 14, 3, how);
  // The leaf that is still rolled up.
  body.tube(
    [
      [top.x, top.y + 2],
      [top.x + 1, top.y - 3],
      [top.x + 3 + (how.lean ?? 0) * 0.5, top.y - 5],
    ],
    [1.4, 0.5],
    LEAF.slice(2),
  );
  return { ground: shadow(blank(), X, Y, 8), body };
}

const COBS = [
  [1, 12],
  [-1, 16],
] as const;

/** Bare rows of grain, half out of their husk, one to each side. */
function cobs(body: Sketch, glow: Sketch, { lean = 0, eyes = 0, stretch = 1, up = 0, lids = 0 }: Growing): void {
  for (const [side, z] of COBS) {
    const x = X + side * 4 + lean * 0.6,
      y = Y - up - z * stretch;
    body.ball(x, y, 2.9, 5, GRAIN, { edge: INK, turn: side * 0.04 });
    for (const [dx, dy] of [
      [0, -3],
      [-1, -1],
      [1, -1],
      [0, 1],
    ])
      body.dot(x + dx, y + dy, GRAIN[1]);
    body.tube(
      [
        [x - side * 2.4, y + 5],
        [x + side * 1.5, y + 5.5],
        [x + side * 3.2, y],
      ],
      [1.6, 0.6],
      LEAF.slice(1),
      { edge: INK },
    );
    body.tube(
      [
        [x, y - 4.6],
        [x + side * 1.5 + lean * 0.3, y - 6.5],
      ],
      [0.7, 0.5],
      SILK,
    );
    if (lids > 0) lid(body, x, y - 1, lids, 1);
    if (eyes > 0) {
      // One in each cob: together they are a face that looks out of the leaves.
      body.ball(x, y - 0.5, 2.6, 2.4, [INK]);
      glow.rect(x - 1, y - 1 - (eyes > 1 ? 0.5 : 0), 2, eyes, SIGNS.plantEye);
    }
  }
}

export function ripe(how: Growing = {}, shine?: number): Required<Pose> {
  const { lean = 0, up = 0 } = how;
  const body = blank(),
    glow = blank();
  if (up === 0) heap(body, 5.5);
  const top = stalk(body, 23, 4, how);
  cobs(body, glow, how);
  for (const d of [-3, 0, 3])
    body.tube(
      [
        [top.x, top.y + 1],
        [top.x + d * 0.5, top.y - 3],
        [top.x + lean * 0.5 + d * 1.3, top.y - 4 + Math.abs(d) * 0.7],
      ],
      [0.8, 0.5],
      [SILK[1], SILK[2]],
    );
  if (shine !== undefined) star(glow, X + 5 + lean * 0.6, Y - 15, shine, SIGNS.spark);
  return { ground: shadow(blank(), X, Y, Math.max(4, 9 - up * 0.3)), body, glow };
}

/** It wants to come out: it shakes, looks around and turns the soil over. */
function restless(side: number, eyes: number, frame: number): Pose {
  const { ground, body, glow } = ripe({ lean: side * 3, eyes });
  return { ground, body: turned(body, frame), glow };
}

/** A cob in its husk. */
function cob(up: number, wide = 1): Sketch {
  const y = Y - 6 - up;
  const one = blank().ball(X + 0.5, y - 0.5, 2.9 * wide, 4.8 / wide, GRAIN, { turn: 0.07, bias: -0.2 });
  for (const [dx, dy] of [
    [1, -3],
    [-1, -1],
    [1, 0],
  ])
    one.dot(X + 0.5 + dx, y + dy, GRAIN[1]);
  one.tube(
    [
      [X - 3.4, y + 0.5],
      [X - 2, y + 5],
      [X + 3, y + 1.5],
    ],
    [0.7, 1.7, 0.5],
    LEAF.slice(1, 4),
    { edge: INK },
  );
  return one;
}
/** The husk of a cob that is fired whole opens like a flower, wherever it points. The kernels are already on their way. */
function fired(frame: number): Pose {
  const body = blank(),
    glow = blank();
  const t = [0.1, 0.5, 0.9][frame];
  if (frame === 0) star(glow, X, Y, 8, GRAIN[4], 3).ball(X + 0.5, Y + 0.5, 3.5, 3.5, [SIGNS.spark]);
  for (const angle of around(4, 0.125)) {
    const [dx, dy] = [Math.cos(angle * Math.PI * 2), Math.sin(angle * Math.PI * 2)];
    const at = (far: number, aside: number): [number, number] => [X + dx * far - dy * aside, Y + dy * far + dx * aside];
    body.tube([at(2 + t * 5, 0), at(5 + t * 6, 1.5), at(8 + t * 5, 3 * t)], [0.7, 2 - t * 1.1, 0.5], LEAF.slice(1));
  }
  burst(body, X, Y, t, { angles: around(5, 0.04), reach: 12, fall: 3, size: 2.2, ramp: GRAIN.slice(1) });
  return { body: frame === 0 ? body : body.contour(), glow };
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
      cycle(4, (turn) => tall({ lean: wave(turn) * 1.6 })),
      { ticks: 9, loop: true },
    ),
    ripe: film([ripe({ lean: 0 }), ripe({ lean: 1.6 }), ripe({ lean: 0 }, 2), ripe({ lean: -1.6 }, 1)], {
      ticks: 8,
      loop: true,
    }),
    restless: film([restless(-1, 1, 0), restless(1, 2, 1), restless(-0.6, 2, 2), restless(1, 1, 3)], {
      ticks: 3,
      loop: true,
    }),

    ...endsOf({ ripe, fruit: cob, ramp: GRAIN, glint: [4, -5], late: 'day' }),
    fired: film([0, 1, 2].map(fired), { ticks: [1, 2, 2], outline: false }),
  },
} satisfies EntityDrawing;
