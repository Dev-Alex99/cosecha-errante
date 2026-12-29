import type { EntityDrawing } from '../drawing.ts';
import { gourd } from '../gourd.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { film, flame, star } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The picture of each upgrade, on its card and next to the store. As big as those of the crops: 16 pixels.

const SIDE = 18;
const MIDDLE = SIDE / 2;
const { corn: GRAIN, stone: STONE, root: COAL, pumpkin: PULP } = RAMPS;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

/** A grain that goes through a stone. */
const hardGrain = blank()
  .ball(5.5, 11.5, 4, 4, [STONE[0], STONE[1]])
  .ball(12.5, 11.8, 3.6, 3.6, [STONE[0], STONE[1]], { edge: INK })
  .poly(
    [
      [4, 5],
      [14, 5],
      [9, 16],
    ],
    GRAIN[1],
    { edge: INK },
  )
  .ball(MIDDLE, 6.4, 5, 4.6, GRAIN, { edge: GRAIN[0] });
star(hardGrain, 7, 4, 1, SIGNS.spark);

/** A coal with a flame much taller than itself. */
const longEmber = flame(blank(), MIDDLE, 14, 13, 0.1)
  .ball(6.2, 14, 3.4, 2.4, COAL)
  .ball(11.8, 14, 3.4, 2.4, COAL, { edge: INK })
  .rect(5, 14, 2, 1, RAMPS.fire[2])
  .rect(11, 14, 2, 1, RAMPS.fire[1]);

/** A pumpkin that lets go of its pulp to both sides. */
const heavyPulp = gourd(blank(), { x: MIDDLE, y: 9.5, rx: 5, ry: 4.6 });
for (const side of [-1, 1])
  for (const [dx, dy, r] of [
    [6.6, -4.5, 1.2],
    [7, 1, 1.4],
    [6, 5.5, 1.2],
  ] as const)
    heavyPulp.ball(MIDDLE + side * dx, 9.5 + dy, r, r, PULP.slice(2));

export default {
  pack: 'awakened',
  size: { width: SIDE + 2, height: SIDE + 2 },
  feet: { x: MIDDLE + 1, y: SIDE + 1 },
  outline: INK,
  clips: {
    hardGrain: film([{ body: framed(hardGrain) }], { ticks: 1 }),
    longEmber: film([{ body: framed(longEmber) }], { ticks: 1 }),
    heavyPulp: film([{ body: framed(heavyPulp) }], { ticks: 1 }),
  },
} satisfies EntityDrawing;

/** With room around for its contour. */
function framed(sketch: Sketch): Sketch {
  return new Sketch(SIDE + 2, SIDE + 2).add(sketch, 1, 1);
}
