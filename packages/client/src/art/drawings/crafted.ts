import type { EntityDrawing } from '../drawing.ts';
import { bulb, tear } from '../bulb.ts';
import { carve, gourd } from '../gourd.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { film, star } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The picture of each upgrade of the workshop, as big as the rest (upgrade.ts), which are here from much before.

const SIDE = 22;
const { root: WOOD, lava: COAL, leather: STRAP, basalt: ROCK, pumpkin: CLAY, ash: SMOKE } = RAMPS;
const { corn: GRAIN, leaf: LEAF, tick: THORN } = RAMPS;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

/** Coals in a pot, with hardly any flame and a lot of smoke. */
const slowFire = blank()
  .tube(
    [
      [13, 9],
      [16, 7],
      [12.5, 4.5],
      [15, 2.5],
    ],
    [1.1, 1.3, 1.1, 0.7],
    SMOKE.slice(2),
  )
  .tube(
    [
      [6, 9],
      [4.5, 7],
      [7, 5.5],
      [6, 3.5],
    ],
    [0.9, 1.1, 0.9, 0.6],
    SMOKE.slice(2),
  )
  .ball(10, 15, 7.6, 4.4, CLAY.slice(0, 3), { edge: INK });
for (const [x, y] of [
  [6, 11.4],
  [14, 11.4],
  [10, 10.4],
] as const)
  slowFire.ball(x, y, 2.8, 2.2, COAL.slice(1), { edge: INK }).dot(x - 1, Math.round(y) - 1, COAL[4]);
slowFire.rect(3, 13, 14, 1, CLAY[3]).rect(3, 14, 14, 1, CLAY[1]);

/** The fork with its band drawn back and the stone in it. */
const oakSling = blank()
  .tube(
    [
      [4, 4],
      [10, 10],
      [16, 4],
    ],
    [0.8, 1.2, 0.8],
    STRAP.slice(1),
  )
  .tube(
    [
      [10, 18],
      [10, 12],
      [5, 8.5],
      [4, 3.5],
    ],
    [2.2, 2.2, 1.9, 1.7],
    WOOD.slice(1),
    { edge: INK },
  )
  .tube(
    [
      [10, 12],
      [15, 8.5],
      [16, 3.5],
    ],
    [2.1, 1.9, 1.7],
    WOOD.slice(1),
    { edge: INK },
  )
  .rect(8, 14, 4, 1, STRAP[1])
  .rect(8, 16, 4, 1, STRAP[1])
  .ball(10, 6.4, 3.4, 3, ROCK.slice(1), { edge: INK })
  .rect(8, 5, 2, 1, SIGNS.flash);

/** A cob on its side whose grains leave it in a row. */
const tightCob = blank();
for (const [i, x] of [11, 14.5, 18].entries()) tightCob.ball(x, 10, 2 - i * 0.2, 1.8, GRAIN.slice(2), { edge: INK });
tightCob.rect(11, 10, 9, 1, GRAIN[4]).ball(6, 10, 4.4, 5.2, GRAIN, { edge: INK });
for (const y of [7, 10, 13]) for (const x of [3, 6, 9]) tightCob.dot(x, y, GRAIN[1]);
for (const [far, near, shade] of [
  [4, 9, 2],
  [16, 11, 1],
] as const)
  tightCob.poly(
    [
      [1, near + (far - near) * 0.75],
      [7, far],
      [3, near],
    ],
    LEAF[shade],
    { edge: INK },
  );

/** Its face, and the wick over it with its spark. */
const wickPumpkin = gourd(blank(), { x: 10, y: 13, rx: 8, ry: 6.2, stem: null });
const face = blank();
carve(wickPumpkin, face, { x: 10, y: 13, size: 0.55, mouth: 0.4, eyes: SIGNS.eye, fire: COAL[4] });
wickPumpkin.add(face).tube(
  [
    [10, 7.5],
    [11, 4],
    [15, 3.5],
  ],
  [1.2, 1.1, 0.9],
  RAMPS.straw.slice(1),
  { edge: INK },
);
star(wickPumpkin, 15, 4, 2, RAMPS.fire[2], 1);
wickPumpkin.dot(15, 4, SIGNS.spark);

/** A seed that has already grown its thorns. */
const wildSeed = blank();
for (const [x, y, dx, dy] of [
  [5, 9, -3, -3],
  [4.5, 13, -2.6, 1],
  [6, 17, -3, 2],
  [15, 9, 3, -3],
  [15.5, 13, 2.8, 1],
  [14, 17, 3, 2],
] as const)
  wildSeed.tube(
    [
      [x, y],
      [x + dx, y + dy],
    ],
    [1.7, 0.6],
    [THORN[3], RAMPS.linen[3], RAMPS.linen[4]],
    { edge: INK },
  );
wildSeed.ball(10, 13, 6.4, 6.6, THORN.slice(1), { edge: INK }).tube(
  [
    [10, 7],
    [9.5, 4],
    [13, 2.4],
  ],
  [1.2, 1.1, 0.7],
  LEAF.slice(1),
  { edge: INK },
);

/** Three heaps of colour in a wooden bowl. */
const seasoning = blank()
  .ball(5, 9.5, 3.8, 4.2, RAMPS.chili.slice(1), { edge: INK })
  .ball(15, 9.5, 3.8, 4.2, LEAF.slice(1), { edge: INK })
  .ball(10, 8, 4.2, 5, RAMPS.straw.slice(1), { edge: INK })
  .poly(
    [
      [1, 11],
      [19, 11],
      [15.5, 18.5],
      [4.5, 18.5],
    ],
    WOOD[2],
    { edge: INK },
  )
  .rect(2, 11, 17, 2, WOOD[3])
  .rect(5, 17, 10, 1, WOOD[1]);
for (const [x, y] of [
  [6, 2],
  [13, 1],
  [17, 4],
] as const)
  seasoning.dot(x, y, SIGNS.flash);

/** An onion that cries over a furrow, and what comes out of it. */
const waterTears = blank()
  .ball(10, 18, 8.6, 2, WOOD.slice(0, 3), { edge: INK })
  .tube(
    [
      [10, 18],
      [10, 13.5],
    ],
    [1, 0.8],
    LEAF.slice(1),
    { edge: INK },
  )
  .ball(7.4, 13.4, 2.4, 1.4, LEAF.slice(1), { edge: INK })
  .ball(12.8, 12.8, 2.4, 1.4, LEAF.slice(2), { edge: INK });
bulb(waterTears, { x: 10, y: 7.6, r: 3.6, neck: 5 });
for (const [x, y] of [
  [3.5, 9],
  [16.5, 9],
  [2.6, 14.5],
  [17.4, 14.5],
] as const)
  tear(waterTears, x, y, 1.5);

export default {
  pack: 'crafts',
  size: { width: SIDE, height: SIDE },
  feet: { x: 10, y: SIDE - 2 },
  outline: INK,
  clips: {
    slowFire: film([{ body: slowFire }], { ticks: 1 }),
    oakSling: film([{ body: oakSling }], { ticks: 1 }),
    tightCob: film([{ body: tightCob }], { ticks: 1 }),
    wickPumpkin: film([{ body: wickPumpkin }], { ticks: 1 }),
    wildSeed: film([{ body: wildSeed }], { ticks: 1 }),
    seasoning: film([{ body: seasoning }], { ticks: 1 }),
    waterTears: film([{ body: waterTears }], { ticks: 1 }),
  },
} satisfies EntityDrawing;
