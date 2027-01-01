import type { EntityDrawing } from '../drawing.ts';
import { carve, gourd, lobed } from '../gourd.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, endsOf, heap, lid, turned, type Growing } from '../plants.ts';
import type { Sketch } from '../sketch.ts';

// It creeps over the soil, and ends in one single fruit, wider than anything else that grows. Its bomb is in bomb.ts.

const { leaf: LEAF, pumpkin: SKIN, linen: LINEN, soil: SOIL, corn: GRAIN } = RAMPS;

function seed(sunk: number): Pose {
  const body = heap(blank(), 6);
  // One, pale and pointed, standing.
  body.ball(X, Y - 4 + sunk, 2.4, 2.8, LINEN.slice(1), { edge: INK }).rect(X, Y - 8 + sunk, 1, 2, LINEN[3]);
  body.rect(X - 1, Y - 5 + sunk, 1, 2, LINEN[2]);
  for (const [x, y] of [
    [-4, -1],
    [4, 0],
    [3, -2],
  ])
    body.dot(X + x, Y + y - 0.5, SOIL[0]);
  return { ground: shadow(blank(), X, Y, 7), body };
}

/** A curl, as a spring: it holds on to whatever is near. */
function tendril(on: Sketch, x: number, y: number, side: number): void {
  on.tube(
    [
      [x, y],
      [x + side * 4, y - 5],
      [x + side * 7, y - 1],
      [x + side * 4, y - 1.5],
    ],
    [0.6, 0.5],
    [LEAF[3]],
  );
}

function sprout(lean: number): Pose {
  const body = heap(blank(), 4.5);
  body.tube(
    [
      [X, Y - 2],
      [X - 1, Y - 5],
      [X - 2 + lean, Y - 7],
    ],
    [1, 0.8],
    LEAF.slice(1, 3),
  );
  tendril(body, X + 1, Y - 3, 1);
  lobed(body, X - 2 + lean, Y - 8.5, 5, lean * 0.02);
  return { ground: shadow(blank(), X, Y, 6), body };
}

function vine(on: Sketch, { lean = 0, stretch = 1, up = 0, fold = 0 }: Growing): void {
  const foot = Y - up;
  on.tube(
    [
      [X - 11, foot - 2],
      [X - 3, foot - 6 * stretch],
      [X + 5, foot + 1],
      [X + 11, foot - 4 * stretch],
    ],
    [1.2, 1.4, 1],
    LEAF.slice(0, 3),
  );
  lobed(
    on,
    X - 9 + lean,
    foot - (7 - fold * 4) * stretch,
    5.6 - fold,
    -0.04 + lean * 0.02 - fold * 0.1,
    LEAF.slice(0, 4),
  );
  lobed(
    on,
    X + 9 + lean,
    foot - (8 - fold * 4) * stretch,
    5.6 - fold,
    0.04 + lean * 0.02 + fold * 0.1,
    LEAF.slice(0, 4),
  );
}

function tall(how: Growing): Pose {
  const { lean = 0 } = how;
  const body = heap(blank(), 5);
  vine(body, how);
  lobed(body, X + lean, Y - 5, 5, lean * 0.02);
  // Its flower, a yellow trumpet.
  const [x, y] = [X + 2 + lean * 1.3, Y - 12];
  for (const turn of [-0.4, -0.27, -0.12])
    body.ball(
      x + Math.cos(turn * Math.PI * 2) * 2.6,
      y + Math.sin(turn * Math.PI * 2) * 2.2,
      2.4,
      1.6,
      GRAIN.slice(1),
      {
        edge: INK,
        turn,
      },
    );
  body.ball(x, y + 1, 1.6, 1.4, SKIN.slice(1, 4));
  return { ground: shadow(blank(), X, Y, 11), body };
}

export function ripe(how: Growing = {}, shine?: number): Required<Pose> {
  const { lean = 0, up = 0, stretch = 1, eyes = 0, lids = 0 } = how;
  const body = blank(),
    glow = blank();
  if (up === 0) heap(body, 6);
  vine(body, { ...how, lean: lean * 0.5 });
  const [x, y] = [X + lean * 0.5, Y - up - 8.5 * stretch];
  gourd(body, { x, y, rx: 11.5 / Math.sqrt(stretch), ry: 8.5 * stretch, stem: lean * 0.5 });
  lobed(body, x - 5, y - 8 * stretch, 3.4, -0.03);
  if (eyes > 0) carve(body, glow, { x, y: y - 0.5, size: 0.72, mouth: eyes - 1, eyes: SIGNS.plantEye, fire: SKIN[3] });
  if (lids > 0) {
    for (const side of [-1, 1]) lid(body, x + side * 4.5, y - 1, lids, 3);
    // It breathes through it.
    body.rect(x - 1, y + 4, 2.5, 1, INK);
  }
  if (shine !== undefined) star(glow, X - 5 + lean * 0.5, Y - 12, shine, SIGNS.spark);
  return { ground: shadow(blank(), X, Y, Math.max(5, 13 - up * 0.4)), body, glow };
}

/** It wants to come out: it jumps in its place, and the light that it has inside is seen. */
function restless(side: number, eyes: number, frame: number): Pose {
  const { ground, body, glow } = ripe({ lean: side * 2.5, eyes, stretch: frame % 2 ? 1.08 : 0.94 });
  return { ground, body: turned(body, frame, 11), glow };
}

const fruit = (up: number, wide: number): Sketch =>
  gourd(blank(), { x: X, y: Y - 5 - up, rx: 5.6 * wide, ry: 4.6 / wide });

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
      cycle(4, (turn) => tall({ lean: wave(turn) * 1.1 })),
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
        [[11, 12, 8]],
        [
          [11, 10, 9],
          [-3, 17, 8],
        ],
        [[0, 14, 12]],
      ],
      fruit,
      ramp: SKIN,
      glint: [3, -4],
      late: 'day',
    }),
  },
} satisfies EntityDrawing;
