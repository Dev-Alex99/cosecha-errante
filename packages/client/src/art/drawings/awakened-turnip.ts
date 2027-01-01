import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Color } from '../palette.ts';
import {
  around,
  blaze,
  buried,
  burst,
  cycle,
  film,
  flashed,
  risen,
  shadow,
  sparks,
  star,
  wave,
  type Pose,
} from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { crown, furrow, grin, rim, root } from '../taproot.ts';

// It stands on the tip of its root, like a spinning top, and swims under the ground: what is seen then is its leaves.

const SIZE = { width: 96, height: 84 };
const [X, Y] = [48, 70];
const { soil: SOIL, linen: PALE, leaf: LEAF } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  late?: number;
  up?: number;
  lean?: number;
  stretch?: number;
  mouth?: number;
  droop?: number;
  eyes?: Color | null;
  /** In the turn of its eyes, from 0 to 1. */
  dizzy?: number;
}
function turnip(how: Doing = {}): Required<Pose> {
  const { late = 0, up = 0, lean = 0, stretch = 1, mouth = 0.2, droop = 0, eyes = SIGNS.plantEye, dizzy } = how;
  const body = blank(),
    glow = blank();
  const x = X + lean,
    y = Y - up - 19;
  crown(body, x + lean * 0.4, y - 8 * stretch, 1.2, { lean: -lean, late, droop });
  // Its skin is the whitest of all: it is what the night leaves of it.
  const own = blank();
  root(own, { x, y, r: 13, long: 13, stretch, bend: -lean * 0.8, ramp: PALE.slice(1) });
  rim(glow, own, y - 11 * stretch, y + 12, PALE[3]);
  body.add(own);
  grin(body, glow, { x: x + 1.5, y: y - 1, size: 1.15, open: 1, mouth, eyes, dizzy });
  return { ground: shadow(blank(), X, Y, 9 - up * 0.2), body, glow };
}

/** Only its leaves, over the furrow that it leaves. `long`: how much of it there already is. */
function under(turn: number, long = 5, lean = -5): Pose {
  const body = furrow(blank(), X, Y, long);
  crown(body, X, Y - 4, 0.72, { lean, late: turn });
  body.ball(X, Y - 2, 9, 5, SOIL.slice(0, 4), { edge: INK });
  burst(body, X + 5, Y - 4, turn, {
    angles: [0.6, 0.72, 0.85, 0.95],
    reach: 11,
    rise: 5,
    fall: 6,
    size: 2,
    ramp: SOIL.slice(1),
  });
  return { ground: shadow(blank(), X - long, Y, 11 + long), body };
}
const clods = (pose: Pose, t: number, size = 3.6): Pose => ({
  ...pose,
  body: burst(pose.body!, X, Y - 2, t, {
    angles: around(9, 0.52),
    reach: 26,
    flat: 0.5,
    rise: 12,
    size,
    ramp: SOIL.slice(1),
  }),
});
/** Where it is about to come out, the soil swells and cracks. */
function swell(turn: number, high: number): Pose {
  const body = blank(),
    shake = wave(turn) * 1.4;
  crown(body, X + shake, Y - 3 - high, 0.5 + high * 0.03, { droop: -0.5, late: turn });
  body.ball(X, Y - 2, 11 + high * 0.3, 4 + high * 0.6, SOIL.slice(0, 4), { edge: INK });
  for (const [dx, dy] of [
    [-5, 0],
    [1, 1],
    [6, -1],
  ])
    body.rect(X + dx, Y - 3 - high * 0.5 + dy, 1, 2 + high * 0.4, SOIL[0]);
  return clods({ ground: shadow(blank(), X, Y, 13), body }, (turn + 0.2) % 1, 1.4 + high * 0.15);
}
/** It sinks turning, as a screw. */
const sinks = (t: number, turn: number): Pose =>
  clods(
    risen(turnip({ lean: wave(turn) * 2, droop: -0.4 * t, late: turn, mouth: 0.6 }), Math.round(t * 30), Y, blank),
    t,
    2.6,
  );

const gone = (t: number): Pose => ({
  body: burst(
    burst(blank(), X, Y - 18, t, { angles: around(9, 0.04), reach: 25, fall: 22, size: 4, ramp: PALE.slice(1) }),
    X,
    Y - 30,
    t,
    { angles: [0.55, 0.65, 0.75, 0.85, 0.95], reach: 22, rise: 4, fall: 20, size: 2.6, ramp: LEAF.slice(1) },
  ),
});

const walk = film(
  cycle(4, (step) => turnip({ late: step, lean: wave(step) * 2.4, up: Math.abs(wave(step)) * 3 })),
  { ticks: 4, loop: true },
);
export default {
  pack: 'turnip',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    walk,
    /** As long as it takes it to dig. */
    dig: film([sinks(0.15, 0.1), sinks(0.4, 0.4), sinks(0.7, 0.7), under(0.3, 1, -1)], {
      stays: true,
      ticks: [2, 3, 3, 2],
    }),
    under: film(
      cycle(4, (turn) => under(turn)),
      { ticks: 3, loop: true },
    ),
    /** It comes up with its mouth open on frame 4, and falls back on its tip. */
    leap: film(
      [
        swell(0.1, 1),
        swell(0.4, 3),
        swell(0.7, 5),
        swell(0.95, 8),
        clods(turnip({ up: 10, stretch: 1.22, mouth: 1.3, droop: 0.4, eyes: SIGNS.spark }), 0.25),
        clods(turnip({ up: 6, stretch: 1.06, mouth: 1.1, droop: 0.1, eyes: SIGNS.spark }), 0.55),
        clods(turnip({ stretch: 0.86, mouth: 0.4, droop: 0.3 }), 0.85),
      ],
      { ticks: [5, 5, 4, 4, 3, 3, 4], impact: 4 },
    ),
    /** Its eyes go round, each one on its own, and so does the rest of it. */
    dizzy: film(
      cycle(6, (turn) => {
        const pose = turnip({ dizzy: turn, lean: wave(turn) * 3.4, late: turn, droop: 0.55, mouth: 0, stretch: 0.94 });
        for (const at of [0, 0.5]) {
          const a = (turn + at) * Math.PI * 2;
          star(pose.glow, X + Math.cos(a) * 15, Y - 36 + Math.sin(a) * 4, Math.sin(a) > 0 ? 2 : 1, SIGNS.plantEye);
        }
        return pose;
      }),
      { ticks: 4, loop: true },
    ),
    birth: film(
      [
        clods(risen(turnip({ eyes: null, mouth: 0 }), 32, Y, blank), 0.1),
        clods(risen(turnip({ eyes: null, mouth: 0, late: 0.3 }), 16, Y, blank), 0.4),
        clods(turnip({ up: 7, stretch: 1.14, mouth: 1, droop: 0.4 }), 0.7),
        turnip({ stretch: 0.86, mouth: 0.3, droop: 0.3 }),
      ],
      { ticks: [3, 3, 4, 4] },
    ),
    hurt: film(sparks(blank, X + 3, Y - 18, 11), { ticks: 2, outline: false }),
    burn: film(
      blaze([SIZE.width, SIZE.height], { x: X, y: Y }, [
        [-9, 9, 11],
        [9, 8, 10],
        [0, 13, 18],
      ]),
      { ticks: 2.5, loop: true, outline: false },
    ),
    die: film(
      [
        { ground: shadow(blank(), X, Y, 9), body: flashed(turnip({ stretch: 0.9 }).body) },
        { ground: shadow(blank(), X, Y, 8), body: buried(turnip({ stretch: 1.1, droop: 0.8, eyes: null }).body, Y) },
        gone(0.2),
        gone(0.45),
        gone(0.7),
        gone(0.9),
      ],
      { ticks: [2, 2, 2, 3, 3, 4] },
    ),
  },
} satisfies EntityDrawing;
