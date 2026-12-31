import type { EntityDrawing } from '../drawing.ts';
import { SIZE, X, Y } from '../farmer.ts';
import { INK, RAMPS } from '../palette.ts';
import { cycle, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What is seen on a player of each upgrade of the workshop: on their back or at their hip, never on the hat, which says who
// they are. With their feet in the same place as them, and it follows their hat (render/gear.ts).

const { root: WOOD, pumpkin: CLAY, leather: STRAP, ash: SMOKE, fire: FIRE } = RAMPS;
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
  },
} satisfies EntityDrawing;
