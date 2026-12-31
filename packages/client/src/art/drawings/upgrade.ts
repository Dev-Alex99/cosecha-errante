import { bulb, tear } from '../bulb.ts';
import type { EntityDrawing } from '../drawing.ts';
import { gourd } from '../gourd.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { film, flame, star } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The picture of each upgrade, on its card and next to the store. As big as those of the crops: 16 pixels.

const SIDE = 18;
const MIDDLE = SIDE / 2;
const { corn: GRAIN, stone: STONE, root: COAL, pumpkin: PULP, leaf: LEAF, straw: WICKER, skin: SKIN } = RAMPS;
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

/** A hand open under three grains of what it has just pulled out. */
const goodHand = blank()
  .tube(
    [
      [2, 14],
      [6, 16.5],
      [11.5, 14.5],
    ],
    [2, 2.8, 2.2],
    SKIN,
  )
  .tube(
    [
      [11, 14.5],
      [14, 13.5],
      [16, 10.5],
    ],
    [2, 1.5, 1.1],
    SKIN,
    { edge: SKIN[0] },
  );
for (const [x, y] of [
  [5, 8.5],
  [12.5, 7.5],
  [8.8, 4],
] as const) {
  goodHand.tube(
    [
      [x, y - 2],
      [x + 2.6, y - 4],
    ],
    [1.1, 0.5],
    LEAF.slice(1),
    { edge: INK },
  );
  goodHand.ball(x, y, 2.8, 2.8, GRAIN, { edge: INK });
}

/** A sprout inside its wicker. */
const patience = blank()
  .tube(
    [
      [MIDDLE, 14],
      [MIDDLE - 0.5, 9],
      [MIDDLE, 5],
    ],
    [1, 0.8],
    RAMPS.stem.slice(1),
  )
  .tube(
    [
      [MIDDLE, 7],
      [5, 2.5],
      [2.5, 4.5],
    ],
    [0.7, 2, 0.5],
    LEAF.slice(1),
    { edge: INK },
  )
  .tube(
    [
      [MIDDLE, 6],
      [13, 1.5],
      [15.5, 3.5],
    ],
    [0.7, 2, 0.5],
    LEAF.slice(1),
    { edge: INK },
  );
for (const y of [11, 13, 15, 17])
  for (let x = 2 + (y > 14 ? 1 : 0); x < 16 - (y > 14 ? 1 : 0); x++)
    patience
      .dot(x, y - 1, WICKER[(x + (y >> 1) * 2) % 4 < 2 ? 3 : 2])
      .dot(x, y, WICKER[(x + (y >> 1) * 2) % 4 < 2 ? 2 : 1]);

/** A corn cob, a chilli and a pumpkin, all in one bowl. */
const bigRation = gourd(blank(), { x: 11.5, y: 7.2, rx: 5, ry: 4.4 })
  .tube(
    [
      [4.5, 12],
      [4, 7],
      [5.5, 2],
    ],
    [2.2, 2.4, 1],
    GRAIN,
    { edge: INK },
  )
  .ball(MIDDLE, 14, 8, 3.8, RAMPS.root, { edge: INK })
  .rect(2, 12, 14, 1, RAMPS.root[3])
  .rect(4, 14, 2, 1, SIGNS.flash);

/** An onion that cries a puddle. */
const longCry = bulb(blank(), { x: MIDDLE, y: 8.6, r: 4.6, neck: 7.6 }).ball(MIDDLE, 16, 7, 1.6, RAMPS.stream, {
  edge: INK,
});
for (const [x, y] of [
  [3, 11],
  [15, 11],
] as const)
  tear(longCry, x, y, 1.5);

export default {
  pack: 'awakened',
  size: { width: SIDE + 2, height: SIDE + 2 },
  feet: { x: MIDDLE + 1, y: SIDE + 1 },
  outline: INK,
  clips: {
    hardGrain: film([{ body: framed(hardGrain) }], { ticks: 1 }),
    longEmber: film([{ body: framed(longEmber) }], { ticks: 1 }),
    heavyPulp: film([{ body: framed(heavyPulp) }], { ticks: 1 }),
    goodHand: film([{ body: framed(goodHand) }], { ticks: 1 }),
    patience: film([{ body: framed(patience) }], { ticks: 1 }),
    bigRation: film([{ body: framed(bigRation) }], { ticks: 1 }),
    longCry: film([{ body: framed(longCry) }], { ticks: 1 }),
  },
} satisfies EntityDrawing;

/** With room around for its contour. */
function framed(sketch: Sketch): Sketch {
  return new Sketch(SIDE + 2, SIDE + 2).add(sketch, 1, 1);
}
