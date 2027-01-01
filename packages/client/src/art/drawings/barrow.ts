import { bulb } from '../bulb.ts';
import type { EntityDrawing } from '../drawing.ts';
import { SIZE, X, Y } from '../farmer.ts';
import { INK, RAMPS } from '../palette.ts';
import { cycle, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What somebody with a barrow pushes after they have pulled out a whole bed: full of what they took, with its wheel going
// round. Empty, it goes on their back (gear.ts). With their feet in the same place as them.

const { root: WOOD, leather: STRAP, corn: GRAIN, chili: RED, leaf: LEAF, pumpkin: ORANGE } = RAMPS;
type Point = readonly [x: number, y: number];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const at = ([x, y]: Point): [number, number] => [X + x, Y - y];

/** One of each crop, lying on the heap. */
const FRUITS = {
  corn: (on: Sketch, x: number, y: number, lean: number): void => {
    on.tube(
      [
        [x - 3, y + lean],
        [x + 2.5, y - lean],
      ],
      [2, 2.4, 1.7],
      GRAIN.slice(0, 4),
      { edge: INK },
    ).tube(
      [
        [x - 4, y + lean + 1],
        [x - 1, y + lean],
      ],
      [1.5, 0.7],
      LEAF.slice(1),
    );
  },
  chili: (on: Sketch, x: number, y: number, lean: number): void => {
    on.tube(
      [
        [x - 3, y - 1],
        [x, y + lean],
        [x + 3.5, y - 2],
      ],
      [1.9, 1.8, 0.7],
      RED.slice(0, 4),
      { edge: INK },
    ).rect(x - 4, y - 2, 2, 1, LEAF[3]);
  },
  pumpkin: (on: Sketch, x: number, y: number): void => {
    on.ball(x, y, 4.2, 3.6, ORANGE.slice(1), { edge: INK })
      .rect(x - 2, y - 1, 1, 4, ORANGE[1])
      .rect(x + 2, y - 1, 1, 4, ORANGE[1])
      .rect(x, y - 5, 1, 2, LEAF[2]);
  },
  onion: (on: Sketch, x: number, y: number, lean: number): void => {
    bulb(on, { x, y, r: 3, neck: 5, lean });
  },
} as const;
type Fruit = keyof typeof FRUITS;

/** The ones at the back first. */
function heap(on: Sketch, fruit: Fruit, x: number, up: number, half: number): void {
  for (const [dx, dy, lean] of [
    [0.05, 5, 1],
    [-0.6, 1.8, -1],
    [0.65, 1.8, 1],
  ] as const)
    FRUITS[fruit](on, ...at([x + dx * half, up + dy]), lean);
}
const wheel = (on: Sketch, x: number, up: number, rx: number, turn: number): void => {
  const [cx, cy] = at([x, up]);
  on.ball(cx, cy, rx, 3.6, STRAP.slice(1), { edge: INK }).ball(cx, cy, rx * 0.5, 1.8, WOOD.slice(2));
  // One of its spokes, to see that it turns.
  const a = turn * Math.PI;
  on.dot(Math.round(cx + Math.cos(a) * rx * 0.7), Math.round(cy + Math.sin(a) * 2.4), WOOD[3]);
};
/** Its box: wider at its mouth. */
function box(on: Sketch, x: number, up: number, top: number, bottom: number, tall: number): void {
  on.poly([at([x - top, up + tall]), at([x + top, up + tall]), at([x + bottom, up]), at([x - bottom, up])], WOOD[2], {
    edge: INK,
  });
  const [left, y] = at([x - top + 1, up + tall - 1]);
  on.rect(left, y, top * 2 - 1, 1, WOOD[3]).rect(left + 1, y + Math.round(tall / 2), top * 2 - 3, 1, WOOD[1]);
}

/** In front of them, that they look to a side. */
const side = (fruit: Fruit) =>
  cycle(4, (turn): Pose => {
    const body = blank();
    heap(body, fruit, 17, 10, 8);
    // The leg that it rests on, and the pole in their hands.
    body.tube([at([11, 5]), at([10, -2])], [1], WOOD.slice(0, 2), { edge: INK });
    body.tube([at([4, 9]), at([11, 8])], [1], WOOD.slice(1), { edge: INK });
    box(body, 17, 5, 9, 6, 6);
    wheel(body, 23, 1, 3.8, turn);
    return { body };
  });
/** Coming, over their legs. */
const front = (fruit: Fruit) =>
  cycle(4, (turn): Pose => {
    const body = blank();
    heap(body, fruit, 0, 3, 7);
    box(body, 0, -3, 9, 7, 6);
    wheel(body, 0, -3.5, 1.8, turn);
    return { body };
  });
/** Going, beyond them: what is seen of it is what their hat does not cover, to both sides. */
const back = (fruit: Fruit) =>
  cycle(4, (): Pose => {
    const body = blank();
    for (const lean of [-1, 1] as const) {
      FRUITS[fruit](body, ...at([lean * 8, 19]), lean);
      FRUITS[fruit](body, ...at([lean * 13, 16]), lean);
    }
    box(body, 0, 8, 18, 14, 7);
    return { body };
  });

const ROLLS = { ticks: 2, loop: true } as const;
const views = <F extends Fruit>(fruit: F) =>
  ({
    [fruit]: film(side(fruit), ROLLS),
    [`${fruit}Front`]: film(front(fruit), ROLLS),
    [`${fruit}Back`]: film(back(fruit).slice(0, 1), ROLLS),
  }) as Record<F | `${F}Front` | `${F}Back`, ReturnType<typeof film>>;

export default {
  pack: 'crafts',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: { ...views('corn'), ...views('chili'), ...views('pumpkin'), ...views('onion') },
} satisfies EntityDrawing;
