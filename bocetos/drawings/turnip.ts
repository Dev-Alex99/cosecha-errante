import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, endsOf, heap, turned, type Growing } from '../plants.ts';
import type { Sketch } from '../sketch.ts';
import { crown, grin, root } from '../taproot.ts';

// Most of it is under the ground: what is seen is a big rosette and, when it is ripe, two rosy shoulders.

const { leaf: LEAF, linen: PALE, soil: SOIL } = RAMPS;

function seed(sunk: number): Pose {
  const body = heap(blank(), 6);
  for (const [x, y] of [
    [-3, -4],
    [2, -5],
    [4, -3],
  ])
    body.ball(X + x, Y + y + sunk, 1.5, 1.5, PALE.slice(1), { edge: INK });
  body.dot(X - 4, Y - 1, SOIL[0]);
  return { ground: shadow(blank(), X, Y, 7), body };
}
function sprout(lean: number): Pose {
  const body = heap(blank(), 4.5);
  crown(body, X, Y - 3, 0.4, lean);
  return { ground: shadow(blank(), X, Y, 6), body };
}
function tall({ lean = 0 }: Growing): Pose {
  const body = heap(blank(), 6);
  crown(body, X, Y - 3, 0.78, lean);
  return { ground: shadow(blank(), X, Y, 9), body };
}
export function ripe(how: Growing = {}, shine?: number): Required<Pose> {
  const { lean = 0, up = 0, stretch = 1, eyes = 0 } = how;
  const body = blank(),
    glow = blank();
  const rise = up + eyes * 1.5,
    y = Y - 4.5 - rise;
  crown(body, X + lean * 0.3, y - 5 * stretch, 0.95 * stretch, lean * 1.5);
  root(body, { x: X, y, r: 9, long: up > 0 ? 14 : 2, stretch });
  if (up === 0) heap(body, 9.5, Y + 2);
  if (eyes > 0) grin(body, glow, { x: X, y: y - 1.5, size: 0.8, open: eyes / 2, mouth: 0, eyes: SIGNS.plantEye });
  if (shine !== undefined) star(glow, X - 5, Y - 9, shine, SIGNS.spark);
  return { ground: shadow(blank(), X, Y, Math.max(4, 11 - up * 0.3)), body, glow };
}
function restless(side: number, eyes: number, frame: number): Pose {
  const { ground, body, glow } = ripe({ lean: side * 2.4, eyes });
  return { ground, body: turned(body, frame, 10), glow };
}
function fruit(up: number, wide: number): Sketch {
  const one = blank(),
    y = Y - 6.5 - up;
  crown(one, X, y - 3, 0.36, 0);
  return root(one, { x: X, y, r: 4.8 * wide, long: 7, stretch: 1 / wide });
}
export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    dry: film([seed(0), seed(1)], { ticks: [22, 8], loop: true }),
    sprout: film(cycle(4, (turn) => sprout(wave(turn))), { ticks: 10, loop: true }),
    tall: film(cycle(4, (turn) => tall({ lean: wave(turn) * 1.2 })), { ticks: 9, loop: true }),
    ripe: film([ripe({ lean: 0 }), ripe({ lean: 1.2 }), ripe({ lean: 0 }, 2), ripe({ lean: -1.2 }, 1)], {
      ticks: 8,
      loop: true,
    }),
    restless: film([restless(-1, 1, 0), restless(1, 2, 1), restless(-0.6, 2, 2), restless(1, 1, 3)], {
      ticks: 3,
      loop: true,
    }),
    ...endsOf({ ripe, fruit, ramp: LEAF, glint: [2, -3] }),
  },
} satisfies EntityDrawing;
