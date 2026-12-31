import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { around, burst, cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { Sketch, mix } from '../sketch.ts';

// What the team gets for the shell when it outlives a night: it stays there, for everybody to see.

const SIZE = { width: 112, height: 100 };
const [X, Y] = [56, 76];
const { straw: STRAW, root: WOOD, shell: STONE, soil: SOIL, wetSoil: RICH, wing: WATER, leaf: LEAF } = RAMPS;
const { corn: GRAIN, pumpkin: PULP, linen: LINEN, stem: STEM, skin: WICKER } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

const dust = (sketch: Sketch, t: number, wide = 20): Sketch =>
  burst(sketch, X, Y - 1, t, {
    angles: around(11, 0.04),
    reach: wide,
    flat: 0.4,
    rise: 6,
    size: 4,
    ramp: SOIL.slice(2),
  });

/** One granary: a basket on legs, so that nothing that crawls gets in, under a roof of straw. */
function silo(body: Sketch, x: number, y: number, r: number, tall: number): void {
  const floor = y - 7,
    top = floor - tall;
  for (const dx of [-0.75, 0.75, 0])
    body.tube(
      [
        [x + dx * r, y - (dx ? 1 : 0)],
        [x + dx * r * 0.85, floor],
      ],
      [1.4],
      WOOD,
      { edge: INK },
    );
  const wall = blank().tube(
    [
      [x, floor - r * 0.45],
      [x, top],
    ],
    [r, r * 1.08],
    WICKER,
  );
  // Woven: a strand over and the next one under.
  wall.repaint((color, px, py) => {
    if (py < top - 2 || py > floor) return null;
    if (py === Math.floor(floor)) return WOOD[0];
    return (py + (Math.floor(px / 3) % 2) * 2) % 4 === 0 ? WOOD[1] : color;
  });
  body.add(wall, 0, 0, { edge: INK });
  body.ball(x, floor, r + 1.5, 1.8, WOOD.slice(1), { edge: INK });
  // What there is inside shows through its window.
  if (tall > 9) {
    body.rect(x - 4, floor - tall * 0.62, 8, 6, INK);
    body.ball(x - 1.6, floor - tall * 0.62 + 4, 2, 2, GRAIN).ball(x + 2, floor - tall * 0.62 + 4.4, 1.8, 1.6, PULP);
  }
  const eaves = r + 5,
    peak = top - r * 1.25 - 3;
  const roof = blank()
    .poly(
      [
        [x - eaves, top + 2],
        [x - r * 0.4, peak + 3],
        [x, peak],
        [x + r * 0.4, peak + 3],
        [x + eaves, top + 2],
      ],
      STRAW[2],
    )
    .ball(x, top + 1.5, eaves, 3, [STRAW[2]]);
  roof.repaint((_, px, py) => {
    const wide = Math.max(1, ((py - peak) / (top + 2 - peak)) * eaves),
      side = (px - x) / wide;
    const row = Math.floor(py - top) % 5 === 0 ? -1 : 0,
      straw = (px * 7 + py * 3) % 5 === 0 ? 1 : 0;
    return STRAW[Math.max(0, Math.min(4, Math.round(2.6 - side * 1.7) + row + straw))];
  });
  body.add(roof, 0, 0, { edge: INK });
  body.tube(
    [
      [x, peak + 2],
      [x + 1, peak - 3],
    ],
    [1.3, 0.7],
    STRAW,
  );
}

/** `size`: how many times it has been made bigger, with what there is between one and the next. */
function barn(size: number): Pose {
  const body = blank();
  const first = Math.min(1, size),
    second = Math.max(0, Math.min(1.1, size - 1)),
    third = Math.max(0, Math.min(1.1, size - 2));
  const ground = shadow(blank(), X + second * 3, Y, 13 + second * 9 + third * 5);
  if (second > 0.1) silo(body, X + 19, Y - 5, 6.5 * second + third, (9 + third * 3) * second);
  if (third > 0.1) silo(body, X - 20, Y - 4, 6.5 * third, 10 * third);
  silo(body, X, Y, (8 + second * 1.2 + third) * mix(0.6, 1, first), (12 + second * 3 + third * 3) * first);
  // What no longer fits inside is left at its door.
  if (second >= 1) body.ball(X + 12, Y + 1, 4, 3.4, PULP, { edge: INK }).dot(X + 12, Y - 3, STEM[2]);
  if (third >= 1)
    body
      .ball(X - 11, Y + 1.5, 4, 3.4, WICKER, { edge: INK })
      .ball(X - 12.5, Y - 1.5, 1.7, 1.7, GRAIN)
      .ball(X - 9.6, Y - 1.8, 1.7, 1.7, GRAIN);
  return { ground, body };
}
/** It shakes, it shoots up over its size and it settles, with the dust of the work. */
const builds = (from: number): Pose[] =>
  [0.04, 0.3, 0.7, 1.09, 0.95, 1].map((part, i) => {
    const pose = barn(Math.max(0.12, from + part));
    if (i < 5) dust(pose.body!, 0.1 + i * 0.2, 24);
    if (i === 3) pose.glow = star(blank(), X, Y - 46 - from * 5, 6, SIGNS.flash, 2);
    return pose;
  });

/** A trough of stone at the foot of the well, which takes its water further. */
function trough(body: Sketch, side: number, out: number, turn: number): void {
  const [x, y] = [X + side * (12 + 9 * out), Y - 1];
  body.ball(x, y, 9 * out, 4.6 * out, STONE.slice(1), { edge: INK });
  if (out < 0.8) return;
  body.ball(x, y - 1.4, 6.6, 2.5, [WATER[0]]).rect(x - 3 + wave(turn) * 2, y - 2, 4, 1, WATER[2]);
  body.ball(x + side * 8, y + 2, 2.4, 1.3, LEAF.slice(1), { turn: side * 0.1, edge: INK });
}

/** Round, of stone, with its little roof. `troughs`: how much of those at its sides is there, from 0 to 1. */
function well(up: number, turn = 0, troughs = 0): Pose {
  const body = blank(),
    tall = 9 * up;
  const ground = shadow(blank(), X, Y, 15 + troughs * 12);
  body.tube(
    [
      [X, Y - 3],
      [X, Y - 3 - tall],
    ],
    [12.5],
    STONE.slice(1),
  );
  // Cut to a flat ring: the stones, each one with its joint.
  body.repaint((color, px, py) => {
    const over = ((px + 0.5 - X) / 12.5) ** 2 + ((py + 0.5 - (Y - 3 - tall)) / 5.5) ** 2;
    const under = ((px + 0.5 - X) / 12.5) ** 2 + ((py + 0.5 - (Y - 3)) / 5.5) ** 2;
    if ((py < Y - 3 - tall && over > 1) || (py >= Y - 3 && under > 1)) return null;
    if (over <= 1) return color;
    const row = Math.floor((Y - py) / 4);
    return (Y - py) % 4 === 0 || (px + (row % 2) * 4) % 8 === 0 ? STONE[1] : color;
  });
  // After cutting the ring, which would take them away.
  if (troughs > 0.2) for (const side of [-1, 1]) trough(body, side, troughs, turn);
  const mouth = Y - 3 - tall;
  body.ball(X, mouth, 12.5, 5.5, [STONE[4]]).ball(X, mouth + 0.4, 9.4, 3.7, [STONE[0]]);
  if (up >= 1) {
    body.ball(X, mouth + 1.3, 8, 2.5, [WATER[0]]);
    const x = X + wave(turn) * 4;
    body.rect(x - 2, mouth + 1, 4, 1, WATER[1]).dot(x + 3, mouth + 2, WATER[2]);
  }
  if (up < 0.8) return { ground, body };
  const roof = mouth - 19;
  for (const side of [-1, 1])
    body.tube(
      [
        [X + side * 11, mouth + 1],
        [X + side * 10.5, roof + 2],
      ],
      [1.4],
      WOOD,
      { edge: INK },
    );
  body.rect(X - 10, roof + 5, 21, 2, WOOD[2]).rect(X - 10, roof + 7, 21, 1, WOOD[0]);
  const hangs = mouth - 6 + wave(turn) * 1.2;
  body.rect(X, roof + 7, 1, hangs - roof - 7, STRAW[3]);
  body
    .rect(X - 3, hangs, 7, 5, WOOD[2])
    .rect(X - 3, hangs + 1, 7, 1, WOOD[0])
    .rect(X - 2, hangs - 1, 5, 1, WATER[2]);
  body.poly(
    [
      [X - 16, roof + 4],
      [X - 5, roof - 6],
      [X + 6, roof - 6],
      [X + 16, roof + 4],
    ],
    STRAW[2],
    { edge: INK },
  );
  for (let i = 0; i < 4; i++) body.rect(X - 15 + i * 2.8, roof + 3 - i * 3, 30 - i * 5.6, 1, STRAW[i % 2 ? 1 : 3]);
  const glow = blank();
  if (up >= 1 && turn > 0.4 && turn < 0.7) star(glow, X - 5, mouth + 1, 2, SIGNS.spark);
  return { ground, body, glow };
}

/** A bin of boards with a heap that is always warm: what is left of other harvests, with a fork stuck in it. */
function heap(up: number, turn: number | null): Pose {
  const body = blank();
  const ground = shadow(blank(), X, Y, 17);
  for (const [dx, dy, r] of [
    [-9, 0, 7],
    [9, 0, 7.5],
    [-3, -4, 8.5],
    [4, -5, 8],
    [0, -9, 6],
  ])
    body.ball(X + dx, Y - 3 + dy * up, r, r * 0.75 * up, RICH, { bias: 0.1 });
  for (const [dx, dy, kind] of [
    [-10, -5, 0],
    [-4, -9, 1],
    [6, -10, 0],
    [11, -4, 2],
    [1, -3, 2],
    [-7, -1, 1],
    [3, -14, 0],
  ]) {
    const [x, y] = [X + dx, Y + dy * up];
    if (kind === 0) body.ball(x, y, 2.6, 1.3, LEAF.slice(1), { turn: dx * 0.04 });
    if (kind === 1) body.rect(x, y, 3, 1, GRAIN[2]).dot(x + 1, y - 1, GRAIN[3]);
    if (kind === 2) body.ball(x, y, 1.8, 1.4, PULP);
  }
  body.tube(
    [
      [X + 7, Y - 8 * up],
      [X + 15, Y - 8 * up - 18 * Math.min(1.15, up)],
    ],
    [1.2],
    WOOD,
    { edge: INK },
  );
  // The boards in front, and the posts that hold them.
  body.repaint((color, _, py) => (py >= Y ? null : color));
  for (const [row, y] of [Y - 8, Y - 4].entries())
    body
      .rect(X - 17, y - 1, 35, 1, INK)
      .rect(X - 17, y, 35, 3, WOOD[2 - row])
      .rect(X - 17, y, 35, 1, WOOD[3 - row]);
  for (const x of [X - 18, X, X + 16])
    body
      .rect(x - 1, Y - 11, 5, 12, INK)
      .rect(x, Y - 10, 3, 11, WOOD[2])
      .rect(x, Y - 10, 1, 11, WOOD[3]);
  body.contour();
  // Its warmth, that goes up and comes apart.
  if (turn !== null)
    for (const [dx, late] of [
      [-6, 0],
      [1, 0.36],
      [7, 0.7],
    ]) {
      const t = (turn + late) % 1,
        r = 2.4 * Math.sin(t * Math.PI);
      if (r > 0.8) body.ball(X + dx + wave(t) * 2, Y - 16 - t * 16, r, r * 0.8, LINEN.slice(2));
    }
  return { ground, body };
}

/** How tall it is with each load that is thrown on it. */
const LOADS = [1, 1.35, 1.7] as const;
/** From one height to the next one. */
const loads = (from: number, to: number): Pose[] =>
  [0.2, 0.7, 1.2, 0.94, 1].map((part, i) => {
    const pose = heap(mix(from, to, part), null);
    dust(pose.body!, 0.15 + i * 0.2);
    return pose;
  });

/** Of one side, from the back to the front: where it leaves the ground, how it arches and where it holds the heart. */
const GRIPS = [
  { from: [27, -7], over: [19, -15], to: [6, -8], wide: 4, front: false },
  { from: [31, 5], over: [22, -14], to: [6, 0], wide: 5.4, front: true },
  { from: [16, 12], over: [13, -3], to: [2, 4], wide: 4.6, front: true },
] as const;
/** What opens on them when they are stronger. */
const BLOOMS = [RAMPS.blossom.slice(1), STRAW.slice(1)] as const;
/**
 * Roots with thick bark that arch over the ground and hold the heart from all sides. `grown`: how much of them is out.
 * `strong`: how many times they have grown thicker, with what there is between one and the next.
 */
function bark(grown: number, sprouts = 0, strong = 0): Pose {
  const ground = blank(),
    body = blank();
  for (const [i, { from, over, to, wide: thin, front }] of GRIPS.entries())
    for (const side of [-1, 1]) {
      const wide = thin * (1 + strong * 0.17);
      const sketch = front ? body : ground;
      const reach = (part: number, [x, y]: readonly [number, number]): [number, number] => [
        X + side * mix(from[0], x, part),
        Y + mix(from[1], y, part),
      ];
      const tip = reach(grown, to),
        top = reach(grown * 0.8, over);
      sketch.tube([reach(0, from), top, tip], [wide * mix(0.5, 1, grown), wide * 0.8, 1.2], WOOD, { edge: INK });
      // It splits where it goes into the ground, and its bark has cracks.
      sketch.tube(
        [reach(0, from), [X + side * (from[0] + 7 * grown), Y + from[1] + 3]],
        [wide * 0.7, 0.9],
        WOOD.slice(0, 3),
      );
      const [kx, ky] = [(X + side * from[0] + 2 * top[0] + tip[0]) / 4, (Y + from[1] + 2 * top[1] + tip[1]) / 4];
      sketch
        .rect(kx - 2, ky, 2, 1, WOOD[0])
        .rect(kx + 1, ky + 1, 2, 1, WOOD[0])
        .dot(kx - 1, ky - 2, WOOD[3]);
      if (sprouts > i / 3)
        for (const lean of [-1, 1])
          sketch.ball(kx + lean * 2.4, ky - wide - 1, 2.8, 1.5, LEAF.slice(1), { turn: lean * -0.1, edge: INK });
      for (const [level, petals] of BLOOMS.entries()) {
        const open = Math.min(1, strong - level);
        if (open < 0.4) continue;
        const [fx, fy] = [kx + side * (level ? -7 : 5), ky - wide * (level ? 0.6 : 1)];
        for (const [dx, dy] of [
          [-1.8, 0],
          [1.8, 0],
          [0, -1.6],
          [0, 1.6],
        ])
          sketch.ball(fx + dx * open, fy + dy * open, 1.7 * open, 1.5 * open, petals, { edge: INK });
        sketch.dot(fx, fy, GRAIN[3]);
      }
    }
  return { ground: ground.contour(), body };
}
/** From one strength to the next one. */
const thickens = (from: number): Pose[] =>
  [0.2, 0.6, 1.25, 0.9, 1].map((part, i): Pose => {
    const pose = bark(1, 1, from + part);
    dust(pose.body!, 0.15 + i * 0.2, 34);
    return pose;
  });
const grows = [0.15, 0.45, 0.8, 1.1, 1, 1].map((grown, i): Pose => {
  const pose = bark(grown, i > 3 ? (i - 3) / 2 : 0);
  if (i < 4) dust(pose.body!, 0.15 + i * 0.2, 34);
  return pose;
});

/** Those who live in a lantern: some lights around it that are never still. The point is its foot. */
const swarm = (count: number, wide: number, tall: number, up: number): Pose[] =>
  cycle(8, (turn, frame) => {
    const glow = blank();
    for (let i = 0; i < count; i++) {
      const t = turn * (i % 2 ? 1 : -1) + i / count;
      const [x, y] = [
        X + Math.cos(t * Math.PI * 2) * wide * (1 - (i % 3) * 0.2),
        Y - up + wave(t * 2 + i * 0.3) * tall,
      ];
      const bright = (frame + i * 3) % 8;
      if (bright < 5) glow.rect(x, y, 2, 2, bright < 2 ? SIGNS.flash : STRAW[3]);
      if (bright === 0) star(glow, x, y, 2, STRAW[4]);
    }
    return { glow };
  });

/** Around what was planted with compost: a rim of dark earth and straw in front, and the good that comes out of it. */
const rich = (turn: number): Pose => {
  const body = blank(),
    glow = blank();
  for (const [dx, dy, r] of [
    [-10, 1, 3],
    [10, 1, 3],
    [-5, 3, 3.4],
    [5, 3, 3.4],
    [0, 3.5, 3],
  ])
    body.ball(X + dx, Y + dy, r, r * 0.7, RICH, { bias: 0.25, edge: RICH[0] });
  for (const [dx, dy] of [
    [-11, 0],
    [-5, 2],
    [2, 3],
    [8, 1],
  ])
    body.rect(X + dx, Y + dy, 3, 1, GRAIN[2]).dot(X + dx + 1, Y + dy - 1, GRAIN[3]);
  for (const dx of [-8, 5, 11]) body.dot(X + dx, Y - 1, LEAF[3]).dot(X + dx + 1, Y - 2, LEAF[4]);
  body.contour();
  for (const [dx, late] of [
    [-9, 0],
    [9, 0.33],
    [-2, 0.66],
  ]) {
    const t = (turn + late) % 1,
      [x, y] = [X + dx + wave(t) * 1.4, Y - 4 - t * 20];
    if (t < 0.5) star(glow, x, y, 1, LEAF[4]);
    else if (t < 0.85) glow.dot(x, y, LEAF[3]);
  }
  return { body, glow };
};

/** The water of the well comes up by itself at a plant that nobody has watered. */
function spring(t: number): Pose {
  const body = blank(),
    ground = blank();
  const wide = 4 + t * 9;
  ground.ball(X, Y - 5, wide, wide * 0.5, [WATER[1]]).ball(X, Y - 5, wide - 1.4, wide * 0.5 - 1, [RICH[2]]);
  if (t < 0.55) {
    const tall = Math.sin((t / 0.55) * Math.PI) * 15;
    body.tube(
      [
        [X, Y - 4],
        [X + 1, Y - 5 - tall],
      ],
      [2.6, 1.4],
      WATER,
    );
  }
  burst(body, X, Y - 10, t, { angles: around(9, 0.05), reach: 14, rise: 11, fall: 9, size: 2.6, ramp: WATER });
  return { ground, body };
}

const still = { ticks: 6, loop: true } as const;
const works = { ticks: [2, 2, 2, 3, 3, 1] } as const;
export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    barnBuilt: film(builds(0), works),
    barnWider: film(builds(1), works),
    barnWidest: film(builds(2), works),
    barn: film([barn(1)], { ticks: 1, loop: true }),
    barnWide: film([barn(2)], { ticks: 1, loop: true }),
    barnFull: film([barn(3)], { ticks: 1, loop: true }),
    wellBuilt: film(
      [0.15, 0.6, 1.15, 0.92, 1].map((up, i) => {
        const pose = well(up);
        dust(pose.body!, 0.15 + i * 0.2);
        return pose;
      }),
      { ticks: [2, 2, 3, 3, 3] },
    ),
    well: film(
      cycle(6, (turn) => well(1, turn)),
      still,
    ),
    wellWider: film(
      [0.25, 0.7, 1.15, 0.94, 1].map((out, i) => {
        const pose = well(1, 0, out);
        dust(pose.body!, 0.15 + i * 0.2, 30);
        return pose;
      }),
      { ticks: [2, 2, 3, 3, 3] },
    ),
    wellWide: film(
      cycle(6, (turn) => well(1, turn, 1)),
      still,
    ),
    heapBuilt: film(
      [0.25, 0.7, 1.15, 0.94, 1].map((up, i) => {
        const pose = heap(up, null);
        dust(pose.body!, 0.15 + i * 0.2);
        return pose;
      }),
      { ticks: [2, 2, 3, 3, 3], outline: false },
    ),
    heap: film(
      cycle(6, (turn) => heap(1, turn)),
      { ...still, outline: false },
    ),
    heapHigher: film(loads(LOADS[0], LOADS[1]), { ticks: [2, 2, 3, 3, 3], outline: false }),
    heapHigh: film(
      cycle(6, (turn) => heap(LOADS[1], turn)),
      { ...still, outline: false },
    ),
    heapHighest: film(loads(LOADS[1], LOADS[2]), { ticks: [2, 2, 3, 3, 3], outline: false }),
    heapFull: film(
      cycle(6, (turn) => heap(LOADS[2], turn)),
      { ...still, outline: false },
    ),
    barkThickens: film(thickens(0), { ticks: [3, 3, 3, 3, 3] }),
    barkThick: film([bark(1, 1, 1)], { ticks: 1, loop: true }),
    barkHardens: film(thickens(1), { ticks: [3, 3, 3, 3, 3] }),
    barkHard: film([bark(1, 1, 2)], { ticks: 1, loop: true }),
    barkGrows: film(grows, { ticks: [3, 3, 3, 3, 3, 1] }),
    bark: film([bark(1, 1)], { ticks: 1, loop: true }),
    swarm: film(swarm(6, 11, 5, 19), { ticks: 4, loop: true, outline: false }),
    swarmBig: film(swarm(10, 14, 8, 20), { ticks: 4, loop: true, outline: false }),
    swarmBiggest: film(swarm(14, 17, 11, 21), { ticks: 4, loop: true, outline: false }),
    dazzled: film(swarm(4, 9, 2, 14), { ticks: 3, loop: true, outline: false }),
    rich: film(cycle(6, rich), { ticks: 5, loop: true, outline: false }),
    spring: film([0.08, 0.24, 0.4, 0.56, 0.74, 0.92].map(spring), { ticks: [2, 2, 2, 2, 3, 3], outline: false }),
  },
} satisfies EntityDrawing;
