import type { EntityDrawing } from '../drawing.ts';
import { SIZE, X, Y } from '../farmer.ts';
import { INK, RAMPS } from '../palette.ts';
import { cycle, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What is seen on a player of each upgrade of the workshop: on their back or at their hip, never on the hat, which says who
// they are. With their feet in the same place as them, and it follows their hat (render/gear.ts).

const { root: WOOD, pumpkin: CLAY, leather: STRAP, ash: SMOKE, fire: FIRE } = RAMPS;
const { corn: GRAIN, straw: STRAW, tick: THORN, linen: LINEN } = RAMPS;
type Point = readonly [x: number, y: number];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
const at = ([x, y]: Point): [number, number] => [X + x, Y - y];

/** A forked branch as long as half a player. `prongs`: the near one goes last. */
function oak(grip: Point, fork: Point, prongs: readonly [Point, Point]): Pose {
  const body = blank();
  // The band hangs between them.
  const [one, two] = prongs.map(at),
    low: [number, number] = [(one[0] + two[0]) / 2, (one[1] + two[1]) / 2 + 1];
  body.tube([one, low, two], [0.7, 1.2, 0.7], STRAP.slice(1));
  for (const prong of prongs)
    body
      .tube([at(fork), at(prong)], [1.9, 1.5], WOOD.slice(1), { edge: INK })
      .ball(...at(prong), 1.9, 1.7, WOOD.slice(2));
  body.tube([at(grip), at(fork)], [1.7, 2.2], WOOD.slice(1), { edge: INK });
  const [gx, gy] = at(grip),
    [fx, fy] = at(fork);
  for (const t of [0.3, 0.5]) body.ball(gx + (fx - gx) * t, gy + (fy - gy) * t, 1.9, 0.9, STRAP.slice(1));
  return { body };
}

/** A pot of clay with coals that never go out, and a thread of smoke. */
const pot = (x: number, up: number): Pose[] =>
  cycle(4, (turn, frame) => {
    const [cx, cy] = at([x, up]);
    const body = blank()
      .ball(cx, cy, 3.2, 2.8, CLAY.slice(0, 4), { edge: INK })
      .rect(cx - 2, cy - 3, 5, 1, CLAY[1]);
    const glow = blank().rect(cx - 1, cy - 3, 3, 1, FIRE[1 + (frame % 2)]);
    glow.dot(cx - 1 + (frame % 3), cy - 3, FIRE[3]);
    if (frame === 1) glow.dot(cx + 1, cy - 5, FIRE[2]);
    // Without the contour of the rest, which would make a chain of it.
    for (const late of [0, 0.5]) {
      const t = (turn + late) % 1;
      glow.dot(Math.round(cx + Math.sin((t + late) * 6)), Math.round(cy - 5 - t * 7), SMOKE[t < 0.5 ? 3 : 2]);
    }
    return { body, glow };
  });

/** A belt of grains from the shoulder to the hip, for whoever ties them in a row. */
const belt = (from: Point, to: Point): Pose => {
  const body = blank();
  const [ax, ay] = at(from),
    [bx, by] = at(to);
  body.tube([at(from), at(to)], [1.5], STRAP, { edge: INK });
  for (const t of [0.05, 0.28, 0.51, 0.74, 0.97])
    body.ball(ax + (bx - ax) * t, ay + (by - ay) * t, 1.5, 1.3, GRAIN.slice(2));
  return { body };
};

/** A little pumpkin with a face, already carved, that hangs lit. */
const lantern = (x: number, up: number): Pose[] =>
  cycle(4, (_, frame) => {
    const [cx, cy] = at([x, up]);
    const body = blank().ball(cx, cy, 3.6, 3, CLAY.slice(0, 4), { edge: INK });
    body.tube(
      [
        [cx, cy - 3],
        [cx + 1.5, cy - 5],
      ],
      [0.9],
      STRAW.slice(1),
    );
    const glow = blank()
      .dot(cx - 2, cy - 1, FIRE[3])
      .dot(cx + 1, cy - 1, FIRE[3])
      .rect(cx - 2, cy + 1, 4, 1, FIRE[frame % 2 ? 2 : 3]);
    glow.dot(cx + 1, cy - 6, FIRE[frame % 2 ? 3 : 1]).dot(cx + 2, cy - 6 - (frame % 2), FIRE[2]);
    return { body, glow };
  });

/** A sprig of bramble that comes out from behind the shoulder. */
const sprig = (side: number): Pose => {
  const body = blank();
  const way: Point[] = [
    [side * 3, 5],
    [side * 9, 10],
    [side * 11, 16],
    [side * 8, 20],
  ];
  body.tube(way.map(at), [1.5, 1.4, 1.2, 0.8], THORN.slice(1, 4), { edge: INK });
  for (const [x, up, dx, dy] of [
    [9, 10, 4, 0],
    [11, 14, 4, 2],
    [10, 18, 3, 3],
    [7, 9, -1, 4],
  ] as const)
    body.tube([at([side * x, up]), at([side * (x + dx), up + dy])], [1, 0.5], [LINEN[3], LINEN[4]]);
  return { body };
};

/** A pouch with its mouth open and three heaps of colour. */
const pouch = (x: number, up: number): Pose => {
  const [cx, cy] = at([x, up]);
  const body = blank().ball(cx, cy, 3.6, 3.4, LINEN.slice(1, 4), { edge: INK });
  body.rect(cx - 3, cy - 3, 6, 1, STRAP[2]);
  const glow = blank()
    .rect(cx - 3, cy - 5, 2, 2, RAMPS.chili[3])
    .rect(cx - 1, cy - 6, 2, 3, RAMPS.straw[3])
    .rect(cx + 1, cy - 5, 2, 2, RAMPS.leaf[3]);
  return { body, glow };
};
/** The barrow, empty and upside down on their back, as if it were a shell. */
const shell = (x: number, up: number, half: number): Pose => {
  const [cx, cy] = at([x, up]);
  const body = blank().ball(cx, cy - 8, half > 5 ? 2.4 : 2, 2.4, STRAP.slice(1), { edge: INK });
  // Its poles come out below.
  for (const to of [-1, 1])
    body
      .rect(Math.round(cx + to * (half - 2)) - 1, cy + 4, 3, 5, INK)
      .rect(Math.round(cx + to * (half - 2)), cy + 4, 1, 4, WOOD[3]);
  body.poly(
    [
      [cx - half + 2, cy - 6],
      [cx + half - 2, cy - 6],
      [cx + half, cy + 4],
      [cx - half, cy + 4],
    ],
    WOOD[2],
    { edge: INK },
  );
  return {
    body: body
      .rect(Math.round(cx - half + 2), cy - 3, Math.round(half * 2 - 3), 1, WOOD[3])
      .rect(Math.round(cx - half + 1), cy + 1, Math.round(half * 2 - 2), 1, WOOD[1]),
  };
};
/** Its wheel: it says that they have it, whatever there is on their back. */
const wheel = (x: number, up: number): Pose => {
  const [cx, cy] = at([x, up]);
  const body = blank().ball(cx, cy, 4.6, 4.6, LINEN.slice(1), { edge: INK }).ball(cx, cy, 2.6, 2.6, [INK]);
  return {
    body: body
      .rect(cx - 3, cy, 6, 1, WOOD[3])
      .rect(cx, cy - 3, 1, 6, WOOD[3])
      .dot(cx, cy, GRAIN[3]),
  };
};
const one = (pose: Pose): ReturnType<typeof film> => film([pose], { ticks: 1 });

export default {
  pack: 'crafts',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    sling: film(
      [
        oak(
          [-2, 4],
          [-10, 12],
          [
            [-17, 15],
            [-12, 20],
          ],
        ),
      ],
      { ticks: 1 },
    ),
    slingFront: film(
      [
        oak(
          [6, 4],
          [-9, 11],
          [
            [-17, 13],
            [-12, 19],
          ],
        ),
      ],
      { ticks: 1 },
    ),
    slingBack: film(
      [
        oak(
          [-5, 3],
          [8, 11],
          [
            [12, 19],
            [17, 13],
          ],
        ),
      ],
      { ticks: 1 },
    ),
    pot: film(pot(-6, 4), { ticks: 4, loop: true }),
    potFront: film(pot(8, 4), { ticks: 4, loop: true }),
    potBack: film(pot(-8, 4), { ticks: 4, loop: true }),
    belt: one(belt([-4, 14], [5, 5])),
    beltFront: one(belt([-6, 14], [6, 5])),
    beltBack: one(belt([6, 14], [-6, 5])),
    lantern: film(lantern(6, 4), { ticks: 4, loop: true }),
    lanternFront: film(lantern(-8, 4), { ticks: 4, loop: true }),
    lanternBack: film(lantern(8, 4), { ticks: 4, loop: true }),
    sprig: one(sprig(-1)),
    sprigFront: one(sprig(1)),
    sprigBack: one(sprig(-1)),
    pouch: one(pouch(-5, 3)),
    pouchFront: one(pouch(4, 3)),
    pouchBack: one(pouch(-4, 3)),
    barrow: one(shell(-12, 10, 6)),
    barrowFront: one(shell(0, 11, 14)),
    barrowBack: one(shell(0, 10, 8)),
    wheel: one(wheel(-5, 5)),
    wheelFront: one(wheel(-8, 5)),
    wheelBack: one(wheel(7, 5)),
  },
} satisfies EntityDrawing;
