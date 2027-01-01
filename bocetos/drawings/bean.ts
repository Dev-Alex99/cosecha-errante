import { flower, pod, trio, twine } from '../climber.ts';
import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, endsOf, heap, turned, type Growing } from '../plants.ts';
import type { Sketch } from '../sketch.ts';

// The tallest and the thinnest of all that grows: it climbs over itself, and its pods hang from it.

const { silk: POD, linen: PALE, chili: BEAN } = RAMPS;

function seed(sunk: number): Pose {
  const body = heap(blank(), 6);
  body.ball(X - 1, Y - 4 + sunk, 3, 2, BEAN.slice(1), { edge: INK, turn: 0.08 }).rect(X - 1, Y - 5 + sunk, 2, 1, PALE[4]);
  return { ground: shadow(blank(), X, Y, 7), body };
}
function sprout(lean: number): Pose {
  const body = heap(blank(), 4.5);
  body.tube([[X, Y - 2], [X - 3, Y - 8], [X + lean, Y - 12]], [1.2, 0.8], RAMPS.leaf.slice(1, 4), { edge: INK });
  trio(body, X + lean, Y - 12, 2.6);
  return { ground: shadow(blank(), X, Y, 6), body };
}
function climb(on: Sketch, { lean = 0, stretch = 1, up = 0 }: Growing, high: number, from = 0): (t: number) => [number, number] {
  const top = Y - up - high * stretch;
  const way = [
    [X, Y - up],
    [X + 5, Y - up - high * 0.4],
    [X - 5 + lean * 0.5, Y - up - high * 0.7],
    [X + lean, top],
  ] as const;
  twine(on, way, 1.5, 4, from);
  return (t) => [X + (t > 0.5 ? lean * t : lean * 0.3) + Math.sin(t * 6) * 1.4, Y - up - high * stretch * t];
}
function tall(how: Growing): Pose {
  const body = heap(blank(), 5);
  const at = climb(body, how, 24);
  for (const [t, side] of [[0.3, -1], [0.6, 1], [0.95, -0.4]] as const) {
    const [x, y] = at(t);
    trio(body, x + side * 5, y, 3, side * 0.05);
  }
  flower(body, X + 5, Y - 9);
  flower(body, X - 5, Y - 18);
  return { ground: shadow(blank(), X, Y, 7), body };
}
export function ripe(how: Growing = {}, shine?: number): Required<Pose> {
  const { lean = 0, up = 0, stretch = 1, eyes = 0 } = how;
  const body = blank(),
    glow = blank();
  if (up === 0) heap(body, 6);
  const at = climb(body, how, 32);
  for (const [t, side] of [[0.95, 0], [0.72, 1], [0.6, -1]] as const) {
    const [x, y] = at(t);
    trio(body, x + side * 6, y - 1, 3.6, side * 0.05);
  }
  for (const [t, side, long] of [[0.86, -1, 12], [0.8, 1, 13], [0.5, 1, 11], [0.46, -1, 11]] as const) {
    const [x, y] = at(t);
    pod(body, x + side * 4, y, side * 4 - lean * 0.6, long * stretch, 1.05, eyes > 1);
  }
  if (eyes > 0) {
    // Between its pods, which are its cheeks: two round eyes in the dark.
    const [x, y] = at(0.6);
    body.ball(x, y, 7, 4.6, [RAMPS.maw[0]], { edge: INK });
    for (const side of [-1, 1]) glow.rect(x + side * 3 - 1, y - (eyes > 1 ? 2 : 0), 3, eyes > 1 ? 3 : 1, SIGNS.plantEye);
  }
  if (shine !== undefined) star(glow, X + 7, Y - 22, shine, SIGNS.spark);
  return { ground: shadow(blank(), X, Y, Math.max(4, 8 - up * 0.3)), body, glow };
}
function restless(side: number, eyes: number, frame: number): Pose {
  const { ground, body, glow } = ripe({ lean: side * 4, eyes, stretch: frame % 2 ? 1.06 : 0.96 });
  return { ground, body: turned(body, frame, 8), glow };
}
const fruit = (up: number, wide: number): Sketch => {
  const one = blank(),
    y = Y - 6 - up;
  pod(one, X - 5, y - 3, 11 * wide, 6 / wide, 1.25);
  pod(one, X - 4, y - 1, 8 * wide, 9 / wide, 1.1, true);
  return trio(one, X - 5, y - 4, 1.8);
};
export default {
  pack: 'start',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    dry: film([seed(0), seed(1)], { ticks: [22, 8], loop: true }),
    sprout: film(cycle(4, (turn) => sprout(wave(turn))), { ticks: 10, loop: true }),
    tall: film(cycle(4, (turn) => tall({ lean: wave(turn) * 1.4 })), { ticks: 9, loop: true }),
    ripe: film([ripe({ lean: 0 }), ripe({ lean: 1.6 }), ripe({ lean: 0 }, 2), ripe({ lean: -1.6 }, 1)], {
      ticks: 8,
      loop: true,
    }),
    restless: film([restless(-1, 1, 0), restless(1, 2, 1), restless(-0.6, 2, 2), restless(1, 1, 3)], {
      ticks: 3,
      loop: true,
    }),
    ...endsOf({ ripe, fruit, ramp: POD, glint: [2, -3] }),
  },
} satisfies EntityDrawing;
