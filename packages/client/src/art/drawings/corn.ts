import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, buried, burst, cycle, film, flashed, shadow, star, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The plant, what is picked up from it and what it does when it ends. Its shots are in kernel.ts.

const SIZE = { width: 60, height: 62 };
const [X, Y] = [30, 44];
/** What happens to a plant is told from the middle of its plot, and it stands this much lower. */
const LOWER = 6;
const { leaf: LEAF, corn: GRAIN, soil: SOIL, silk: SILK } = RAMPS;

const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Growing {
  /** Pixels that its top is to one side. What hangs goes further. */
  lean?: number;
  /** How open the eyes of its cobs are, from 0 to 2 pixels. */
  eyes?: number;
  /** How tall it is, being 1 its own height: whoever pulls stretches it. */
  stretch?: number;
  /** Pixels over the ground. */
  up?: number;
}

function heap(on: Sketch, wide: number, y = Y): Sketch {
  return on.ball(X, y - 1, wide, wide * 0.42, SOIL.slice(0, 4), { bias: -0.1 });
}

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
  { lean = 0, stretch = 1, up = 0 }: Growing,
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
        [from.x + side * long * 0.6, from.y - 7 + late * 0.4],
        [from.x + side * long, from.y - 0.5 + late],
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
function cobs(body: Sketch, glow: Sketch, { lean = 0, eyes = 0, stretch = 1, up = 0 }: Growing): void {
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
    if (eyes > 0) {
      // One in each cob: together they are a face that looks out of the leaves.
      body.ball(x, y - 0.5, 2.6, 2.4, [INK]);
      glow.rect(x - 1, y - 1 - (eyes > 1 ? 0.5 : 0), 2, eyes, SIGNS.plantEye);
    }
  }
}

function ripe(how: Growing = {}, shine?: number): Required<Pose> {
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
  for (const [x, up] of [
    [-7, 1],
    [6, 3],
    [-5, 4],
    [8, 1],
  ].map(([dx, y], i) => [dx, (i + frame) % 2 ? y + 1 : 0]))
    body.ball(X + x, Y - 1 - up, 1.7, 1.4, SOIL.slice(1, 4), { edge: INK });
  return { ground, body, glow };
}

/** Moved down to where the plant stands, for what is told from the middle of the plot. */
const inPlot = ({ ground, body, glow }: Pose): Pose => ({
  ...(ground && { ground: blank().add(ground, 0, LOWER) }),
  ...(body && { body: blank().add(body, 0, LOWER) }),
  ...(glow && { glow: blank().add(glow, 0, LOWER) }),
});

/** Leaves in the air, which come down slowly and to one side. */
function leaves(on: Sketch, t: number, high: number, sides = [-1, 1, -0.6, 0.7]): Sketch {
  sides.forEach((side, i) => {
    const x = X + side * (3 + 12 * t) + wave(t + i * 0.3) * 1.5,
      y = Y - high - 7 * Math.sin(t * Math.PI) * (i % 2 ? 1 : 0.6) + (high - 2) * t * t;
    const turn = t * 1.2 + i * 0.7,
      long = 3.4 * (1 - t * 0.45);
    const [dx, dy] = [Math.cos(turn) * long, Math.sin(turn) * long * 0.6];
    on.tube(
      [
        [x - dx, y - dy],
        [x, y - 1],
        [x + dx, y + dy],
      ],
      [0.4, 1.3, 0.4],
      LEAF.slice(1),
      { edge: INK },
    );
  });
  return on;
}

const clods = (on: Sketch, t: number, reach: number, size: number): Sketch =>
  burst(on, X, Y - 2, t, {
    angles: [0.53, 0.6, 0.68, 0.75, 0.83, 0.9, 0.97],
    reach,
    flat: 1,
    fall: reach * 0.3,
    size,
    ramp: SOIL.slice(0, 4),
  });

/** A pull, the plant leaves with its roots, and only leaves are left. */
const harvested = (): Pose[] => [
  ripe({ stretch: 0.86 }),
  ripe({ stretch: 1.16, lean: 1 }),
  {
    ground: shadow(blank(), X, Y, 6),
    body: leaves(clods(flashed(ripe({ up: 4, stretch: 1.05 }).body), 0.3, 9, 2), 0.05, 14),
  },
  { body: leaves(clods(blank(), 0.55, 11, 2), 0.35, 14) },
  { body: leaves(clods(blank(), 0.85, 11, 1.6), 0.7, 14) },
];

/** A bite leaves a hole of round teeth. */
function bitten(x: number, y: number, r: number, plant: Sketch): Sketch {
  return plant.repaint((color, px, py) =>
    Math.hypot(px - x, py - y) < r + Math.sin(px * 2.1 + py) * 0.7 ? null : color,
  );
}

function eaten(): Pose[] {
  const crumbs = (on: Sketch, t: number): Sketch =>
    burst(on, X + 2, Y - 12, t, { angles: around(6, 0.1), reach: 12, fall: 12, size: 1.6, ramp: LEAF.slice(1, 4) });
  const one = bitten(X + 9, Y - 20, 9, ripe({ lean: -2 }).body);
  const two = bitten(X - 6, Y - 22, 11, bitten(X + 9, Y - 17, 11, ripe({ lean: 2 }).body));
  const stump = bitten(X, Y - 20, 14, ripe({ lean: -1 }).body);
  return [
    { ground: shadow(blank(), X, Y, 8), body: crumbs(one, 0.2) },
    { ground: shadow(blank(), X, Y, 7), body: crumbs(two, 0.45) },
    { ground: shadow(blank(), X, Y, 6), body: crumbs(stump, 0.7) },
    { ground: shadow(blank(), X, Y, 5), body: buried(heap(blank(), 4.5), Y + 1) },
  ];
}

/** The ground swells and bursts. Whoever comes out is another entity. */
function awaken(): Pose[] {
  const flash = heap(blank(), 9).ball(X, Y - 4, 7, 5, SOIL.slice(1), { edge: INK });
  return [
    { ground: shadow(blank(), X, Y, 10), body: flash },
    { ground: shadow(blank(), X, Y, 11), body: clods(leaves(blank(), 0.1, 12), 0.3, 20, 4) },
    { ground: shadow(blank(), X, Y, 11), body: clods(leaves(blank(), 0.35, 14), 0.55, 24, 4) },
    { body: clods(leaves(blank(), 0.6, 14), 0.78, 25, 3.6) },
    { body: clods(leaves(blank(), 0.9, 14), 0.98, 25, 3) },
  ];
}

/** A cob in its husk, with a pale contour that says it can be picked up. */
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
function loot(up: number, wide: number, glint?: readonly [number, number, number]): Pose {
  const glow = blank();
  if (glint) star(glow, X + glint[0], Y - 6 - up + glint[1], glint[2], SIGNS.spark);
  return { ground: shadow(blank(), X, Y, 5 - up * 0.4), body: cob(up, wide).contour(SIGNS.loot), glow };
}
const BOUNCES = [loot(0, 1.15), loot(3, 0.95), loot(4, 1, [4, -5, 1]), loot(2, 1, [4, -5, 2])];

/** It falls on the ground: a ring of dust that opens. */
function dust(t: number): Pose {
  const body = blank();
  return {
    body: burst(body, X, Y, t, {
      angles: around(8, 0.03),
      reach: 11,
      flat: 0.4,
      rise: 1,
      size: 2.1,
      ramp: SOIL.slice(2),
    }),
  };
}

/** Nobody came for it: it dries up and falls to pieces. */
const lost = (): Pose[] => {
  const dry = (sketch: Sketch): Sketch =>
    sketch.repaint((color) => {
      const step = [...GRAIN, ...LEAF].indexOf(color as (typeof GRAIN)[number]);
      return step < 0 ? color : SOIL[Math.min(4, step % 5)];
    });
  const bits = (t: number): Pose => ({
    body: burst(blank(), X, Y - 4, t, {
      angles: around(6, 0.1),
      reach: 8,
      flat: 0.5,
      fall: 4,
      size: 2,
      ramp: SOIL.slice(1),
    }),
  });
  return [
    { ground: shadow(blank(), X, Y, 5), body: dry(cob(0, 1.1)) },
    { ground: shadow(blank(), X, Y, 5), body: dry(cob(-2, 1.35)) },
    bits(0.4),
    bits(0.8),
  ];
};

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

    harvested: film(harvested().map(inPlot), { ticks: [2, 1, 2, 3, 4] }),
    eaten: film(eaten().map(inPlot), { ticks: [3, 3, 3, 4] }),
    awaken: film(awaken().map(inPlot), { ticks: [2, 2, 3, 3, 4] }),

    lie: film(BOUNCES, { ticks: [3, 4, 6, 4], loop: true, outline: false }),
    /** It comes and goes faster than it bounces. */
    last: film([BOUNCES[0], { ground: BOUNCES[1].ground }, BOUNCES[2], { ground: BOUNCES[3].ground }], {
      ticks: [3, 2, 3, 2],
      loop: true,
      outline: false,
    }),
    drop: film([0.1, 0.45, 0.85].map(dust), { ticks: [2, 2, 3], outline: false }),
    lost: film(lost(), { ticks: [4, 3, 3, 3] }),

    fired: film([0, 1, 2].map(fired), { ticks: [1, 2, 2], outline: false }),
  },
} satisfies EntityDrawing;
