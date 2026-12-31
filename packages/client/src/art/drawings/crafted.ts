import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { film } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The picture of each upgrade of the workshop, as big as the rest (upgrade.ts), which are here from much before.

const SIDE = 22;
const { root: WOOD, lava: COAL, leather: STRAP, basalt: ROCK, pumpkin: CLAY, ash: SMOKE } = RAMPS;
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

export default {
  pack: 'crafts',
  size: { width: SIDE, height: SIDE },
  feet: { x: 10, y: SIDE - 2 },
  outline: INK,
  clips: {
    slowFire: film([{ body: slowFire }], { ticks: 1 }),
    oakSling: film([{ body: oakSling }], { ticks: 1 }),
  },
} satisfies EntityDrawing;
