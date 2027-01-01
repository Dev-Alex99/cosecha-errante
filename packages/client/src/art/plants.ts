import type { ClipDrawing, LaterPack } from './drawing.ts';
import { INK, RAMPS, SIGNS, type Color, type Ramp } from './palette.ts';
import { around, buried, burst, film, flashed, shadow, star, wave, type Pose } from './parts.ts';
import { Sketch } from './sketch.ts';

// What every crop does in the same way: how it is pulled out, eaten and lost, and what is picked up from it. How each one
// grows is in its own file, in drawings/.

export const SIZE = { width: 60, height: 62 };
export const [X, Y] = [30, 44];
/** What happens to a plant is told from the middle of its plot, and it stands this much lower. */
const LOWER = 6;
const { leaf: LEAF, soil: SOIL } = RAMPS;

export const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

export interface Growing {
  /** Pixels that its top is to one side. What hangs goes further. */
  lean?: number;
  /** How open the eyes of its cobs are, from 0 to 2 pixels. */
  eyes?: number;
  /** How tall it is, being 1 its own height: whoever pulls stretches it. */
  stretch?: number;
  /** Pixels over the ground. */
  up?: number;
  /** How folded its leaves are, from 0 to 1. Less than 0, they reach up. */
  fold?: number;
  /** Asleep: how shut its eyes are, from 0 to 1. Without it they are not seen, or are as open as `eyes` says. */
  lids?: number;
}

/** An eye that sleep shuts: half way there is still a line of it, and then only its lashes. */
export function lid(body: Sketch, x: number, y: number, shut: number, half = 2): void {
  if (shut < 1) {
    body.rect(x - half + 1, y, half * 2 - 1, 1.5, SIGNS.plantEye);
    body.rect(x - half, y - 1, half * 2 + 1, 1, INK);
    return;
  }
  body.rect(x - half + 1, y + 1, half * 2 - 1, 1, INK);
  for (const side of [-1, 1]) body.dot(x + side * half, y, INK);
}

export function heap(on: Sketch, wide: number, y = Y): Sketch {
  return on.ball(X, y - 1, wide, wide * 0.42, SOIL.slice(0, 4), { bias: -0.1 });
}

/** Ripe while the beast watches over it: it nods, it is asleep, `low` of its height, and it stretches when somebody comes back. */
export const sleeper = (ripe: (how: Growing) => Pose, low: number, lean: number): ClipDrawing =>
  film(
    [
      ripe({ fold: 0.5, lids: 0.5, stretch: 1 - (1 - low) / 2, lean: lean / 2 }),
      ripe({ fold: 1, lids: 1, stretch: low, lean }),
      ripe({ fold: -0.5, lids: 0.5, stretch: 1.14 }),
    ],
    { ticks: 6 },
  );

/** Moved down to where the plant stands, for what is told from the middle of the plot. */
export const inPlot = ({ ground, body, glow }: Pose): Pose => ({
  ...(ground && { ground: blank().add(ground, 0, LOWER) }),
  ...(body && { body: blank().add(body, 0, LOWER) }),
  ...(glow && { glow: blank().add(glow, 0, LOWER) }),
});

/** Leaves in the air, which come down slowly and to one side. */
export function leaves(on: Sketch, t: number, high: number, sides = [-1, 1, -0.6, 0.7]): Sketch {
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

export const clods = (on: Sketch, t: number, reach: number, size: number): Sketch =>
  burst(on, X, Y - 2, t, {
    angles: [0.53, 0.6, 0.68, 0.75, 0.83, 0.9, 0.97],
    reach,
    flat: 1,
    fall: reach * 0.3,
    size,
    ramp: SOIL.slice(0, 4),
  });

/** The soil turns over while the plant wants to come out. */
export function turned(on: Sketch, frame: number, wide = 7): Sketch {
  [
    [-wide, 1],
    [wide - 1, 3],
    [2 - wide, 4],
    [wide + 1, 1],
  ].forEach(([dx, y], i) =>
    on.ball(X + dx, Y - 1 - ((i + frame) % 2 ? y + 1 : 0), 1.7, 1.4, SOIL.slice(1, 4), { edge: INK }),
  );
  return on;
}

/** A bite leaves a hole of round teeth. */
export function bitten(plant: Sketch, bites: readonly Bite[]): Sketch {
  for (const [x, up, r] of bites)
    plant.repaint((color, px, py) =>
      Math.hypot(px - X - x, py - Y + up) < r + Math.sin(px * 2.1 + py) * 0.7 ? null : color,
    );
  return plant;
}
/** From its feet: how far to the side, how high and its radius. */
type Bite = readonly [x: number, up: number, r: number];

export interface Fruitful {
  ripe: (how: Growing) => Required<Pose>;
  /** One at a time, from the first to the stump. */
  bites?: readonly [readonly Bite[], readonly Bite[], readonly Bite[]];
  /** What is picked up, with its lowest point on the ground if `up` is 0 and wider when it lands. */
  fruit: (up: number, wide: number) => Sketch;
  /** Of which it is made, to dry it. */
  ramp: Ramp;
  /** Where its spark is, from its middle. */
  glint: readonly [x: number, y: number];
  /** Of what it takes a while to see: how a locust eats it, and how what nobody picked up goes. Its own if it has none. */
  late?: LaterPack;
}

const BITES = [
  [[9, 20, 9]],
  [
    [9, 17, 11],
    [-6, 22, 11],
  ],
  [[0, 20, 14]],
] as const satisfies Fruitful['bites'];

/** The clips that all of them have. The ones that look the same for all are in drawings/crop.ts. */
export function endsOf({
  ripe,
  bites = BITES,
  fruit,
  ramp,
  glint,
  late,
}: Fruitful): Record<'harvested' | 'eaten' | 'lie' | 'last' | 'lost', ClipDrawing> {
  /** A pull, the plant leaves with its roots, and only leaves are left. */
  const harvested: Pose[] = [
    ripe({ stretch: 0.86 }),
    ripe({ stretch: 1.16, lean: 1 }),
    {
      ground: shadow(blank(), X, Y, 6),
      body: leaves(clods(flashed(ripe({ up: 4, stretch: 1.05 }).body), 0.3, 9, 2), 0.05, 14),
    },
    { body: leaves(clods(blank(), 0.55, 11, 2), 0.35, 14) },
    { body: leaves(clods(blank(), 0.85, 11, 1.6), 0.7, 14) },
  ];

  const crumbs = (on: Sketch, t: number): Sketch =>
    burst(on, X + 2, Y - 12, t, { angles: around(6, 0.1), reach: 12, fall: 12, size: 1.6, ramp: LEAF.slice(1, 4) });
  const eaten: Pose[] = [
    { ground: shadow(blank(), X, Y, 8), body: crumbs(bitten(ripe({ lean: -2 }).body, bites[0]), 0.2) },
    { ground: shadow(blank(), X, Y, 7), body: crumbs(bitten(ripe({ lean: 2 }).body, bites[1]), 0.45) },
    { ground: shadow(blank(), X, Y, 6), body: crumbs(bitten(ripe({ lean: -1 }).body, bites[2]), 0.7) },
    { ground: shadow(blank(), X, Y, 5), body: buried(heap(blank(), 4.5), Y + 1) },
  ];

  const loot = (up: number, wide: number, shine = 0): Pose => {
    const glow = blank();
    if (shine) star(glow, X + glint[0], Y - 6 - up + glint[1], shine, SIGNS.spark);
    // A pale contour says that it can be picked up.
    return { ground: shadow(blank(), X, Y, 5 - up * 0.4), body: fruit(up, wide).contour(SIGNS.loot), glow };
  };
  const bounces = [loot(0, 1.15), loot(3, 0.95), loot(4, 1, 1), loot(2, 1, 2)];

  /** Nobody came for it: it dries up and falls to pieces. */
  const dry = (sketch: Sketch): Sketch =>
    sketch.repaint((color) => {
      const step = ([...ramp, ...LEAF] as Color[]).indexOf(color);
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
  const lost: Pose[] = [
    { ground: shadow(blank(), X, Y, 5), body: dry(fruit(0, 1.1)) },
    { ground: shadow(blank(), X, Y, 5), body: dry(fruit(-2, 1.35)) },
    bits(0.4),
    bits(0.8),
  ];

  return {
    harvested: film(harvested.map(inPlot), { ticks: [2, 1, 2, 3, 4] }),
    eaten: film(eaten.map(inPlot), { ticks: [3, 3, 3, 4], pack: late }),
    lie: film(bounces, { ticks: [3, 4, 6, 4], loop: true, outline: false }),
    /** It comes and goes faster than it bounces. */
    last: film([bounces[0], {}, bounces[2], {}], { ticks: [3, 2, 3, 2], loop: true, outline: false }),
    lost: film(lost, { ticks: [4, 3, 3, 3], pack: late }),
  };
}
