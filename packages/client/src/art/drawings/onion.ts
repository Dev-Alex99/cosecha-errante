import { beard, bulb, plume, sorrow, tear } from '../bulb.ts';
import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { cycle, film, shadow, star, wave, type Pose } from '../parts.ts';
import { SIZE, X, Y, blank, endsOf, heap, lid, sleeper, turned, type Growing } from '../plants.ts';
import type { Sketch } from '../sketch.ts';

// A pale drop half out of the soil, with a plume of hollow leaves. What it is thrown for is in cloud.ts.

const { leaf: LEAF, linen: PAPER, soil: SOIL } = RAMPS;

function seed(sunk: number): Pose {
  const body = heap(blank(), 6);
  // A small bulb of last year, with its point up.
  bulb(body, { x: X, y: Y - 4 + sunk, r: 2.6, neck: 6 });
  for (const [x, y] of [
    [-4, -1],
    [4, 0],
    [-5, 0],
  ])
    body.dot(X + x, Y + y - 0.5, SOIL[0]);
  return { ground: shadow(blank(), X, Y, 7), body };
}

/** One blade, bent over itself as when it comes out. */
function sprout(lean: number): Pose {
  const body = heap(blank(), 4.5);
  body.tube(
    [
      [X, Y - 2],
      [X - 1, Y - 13],
      [X + 4 + lean, Y - 12],
      [X + 4 + lean * 1.6, Y - 6],
    ],
    [1.5, 1.4, 0.7],
    LEAF.slice(1),
    { edge: INK },
  );
  return { ground: shadow(blank(), X, Y, 6), body };
}

function tall({ lean = 0 }: Growing): Pose {
  const body = heap(blank(), 5);
  plume(body, X, Y - 4, 0.95, lean);
  bulb(body, { x: X, y: Y - 2, r: 3.6, neck: 7, lean: lean * 0.3 });
  heap(body, 4.6, Y + 1.6);
  return { ground: shadow(blank(), X, Y, 7), body };
}

export function ripe(how: Growing = {}, shine?: number): Required<Pose> {
  const { lean = 0, up = 0, stretch = 1, eyes = 0, fold = 0, lids = 0 } = how;
  const body = blank(),
    glow = blank();
  const foot = Y - up,
    r = 8.4 / Math.sqrt(stretch),
    neck = 14 * stretch;
  if (up > 0) beard(body, X, foot - 2, 12, 4);
  const y = foot - 7.6;
  plume(body, X + lean * 0.7, y - neck + 2, 0.86 * Math.sqrt(stretch), lean * 1.6, Math.max(0, fold) * 0.8);
  bulb(body, { x: X, y, r, neck, lean: lean * 0.7 });
  // The soil still holds it.
  if (up === 0) heap(body, 7, Y + 2);
  if (eyes > 0) {
    sorrow(body, glow, { x: X + 0.5, y: y - 0.5, size: 0.72, open: eyes / 2, mouth: 0.2, eyes: SIGNS.plantEye });
    tear(body, X - 5, y + 3 + eyes, 1.2);
    tear(body, X + 6, y + 6 - eyes, 1.2);
  }
  if (lids > 0) {
    for (const side of [-1, 1]) lid(body, X + side * 3.5, y - 1, lids);
    // Also asleep, one gets away.
    tear(body, X + 5, y + 3, 1.2);
  }
  if (shine !== undefined) star(glow, X - 4 + lean * 0.4, Y - 11, shine, SIGNS.spark);
  return { ground: shadow(blank(), X, Y, Math.max(4, 10 - up * 0.3)), body, glow };
}

/** It wants to come out: it sobs. */
function restless(side: number, eyes: number, frame: number): Pose {
  const { ground, body, glow } = ripe({ lean: side * 2.4, eyes, stretch: frame % 2 ? 1.1 : 0.93 });
  for (const [i, at] of [-1, 1].entries()) {
    const t = ((frame + i * 2) % 4) / 4;
    tear(body, X + at * (8 + t * 7), Y - 12 - Math.sin(t * Math.PI) * 7 + t * 9, 1.3 - t * 0.5);
  }
  return { ground, body: turned(body, frame, 9), glow };
}

function fruit(up: number, wide: number): Sketch {
  const one = blank();
  const y = Y - 5 - up;
  beard(one, X, y + 3, 7, 3);
  one.tube(
    [
      [X, y - 8],
      [X + 2, y - 11],
    ],
    [1.2, 0.7],
    LEAF.slice(1, 4),
  );
  return bulb(one, { x: X, y, r: 4.8, neck: 9, squash: wide });
}

export default {
  pack: 'onion',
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
      cycle(4, (turn) => tall({ lean: wave(turn) * 1.4 })),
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
    asleep: sleeper(ripe, 0.86, 2),
    ...endsOf({ ripe, fruit, ramp: PAPER, glint: [2, -3] }),
  },
} satisfies EntityDrawing;
