import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS, type Color } from '../palette.ts';
import { around, burst, cycle, film, shadow, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';
import { crown, grin, root } from '../taproot.ts';

// It stands on the tip of its root, like a spinning top, and swims under the ground: what is seen then is its leaves.

const SIZE = { width: 96, height: 84 };
const [X, Y] = [48, 70];
const { soil: SOIL, leaf: LEAF } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  late?: number;
  up?: number;
  lean?: number;
  stretch?: number;
  mouth?: number;
  arms?: number;
  eyes?: Color | null;
}
function turnip({ late = 0, up = 0, lean = 0, stretch = 1, mouth = 0.2, arms = 0, eyes = SIGNS.plantEye }: Doing = {}): Required<Pose> {
  const body = blank(),
    glow = blank();
  const middle = { x: X + lean, y: Y - up - 19 };
  crown(body, middle.x + lean * 0.4, middle.y - 9 * stretch, 1.02, -lean, late);
  // Two leaves for arms, with which it keeps its balance.
  for (const side of [-1, 1])
    body.tube(
      [
        [middle.x + side * 9, middle.y - 1],
        [middle.x + side * 16, middle.y + 2 - arms * 6],
        [middle.x + side * (19 - arms * 3), middle.y - 5 - arms * 9 + wave(late + side * 0.2) * 1.5],
      ],
      [1.4, 3, 0.5],
      LEAF.slice(1),
      { edge: INK },
    );
  root(body, { x: middle.x, y: middle.y, r: 12, long: 12, stretch, bend: -lean * 0.8 });
  grin(body, glow, { x: middle.x + 1.5, y: middle.y - 1, size: 1.15, open: 1, mouth, eyes });
  return { ground: shadow(blank(), X, Y, 9 - up * 0.2), body, glow };
}
/** Only its leaves, over the furrow that it leaves. */
function under(turn: number): Pose {
  const body = blank();
  for (let i = 5; i > 0; i--) body.ball(X - i * 6, Y - 1 + (i % 2), 5.5 - i * 0.6, 2.8 - i * 0.3, SOIL.slice(0, 4), { edge: INK });
  crown(body, X, Y - 4, 0.72, -5, turn);
  body.ball(X, Y - 2, 9, 5, SOIL.slice(0, 4), { edge: INK });
  burst(body, X + 5, Y - 4, turn, { angles: [0.6, 0.72, 0.85, 0.95], reach: 11, rise: 5, fall: 6, size: 2, ramp: SOIL.slice(1) });
  return { ground: shadow(blank(), X - 6, Y, 16), body };
}
const out = (pose: Required<Pose>, t: number): Pose => ({
  ...pose,
  body: burst(pose.body, X, Y - 2, t, { angles: around(9, 0.52), reach: 26, flat: 0.5, rise: 12, size: 3.6, ramp: SOIL.slice(1) }),
});
export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    walk: film(
      cycle(4, (step) => turnip({ late: step, lean: wave(step) * 2.4, up: Math.abs(wave(step)) * 3, arms: 0.3 + 0.3 * wave(step) })),
      { ticks: 4, loop: true },
    ),
    dig: film(cycle(4, under), { ticks: 3, loop: true }),
    /** It comes up under whoever it follows on frame 2. */
    leap: film(
      [
        under(0.2),
        under(0.6),
        out(turnip({ up: 9, stretch: 1.2, arms: 1, mouth: 1, eyes: SIGNS.spark }), 0.3),
        out(turnip({ up: 5, stretch: 1.05, arms: 0.8, mouth: 1 }), 0.6),
        turnip({ stretch: 0.86, arms: -0.2, mouth: 0.5 }),
      ],
      { ticks: [5, 5, 3, 3, 4], impact: 2 },
    ),
  },
} satisfies EntityDrawing;
