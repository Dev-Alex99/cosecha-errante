import { SPECKLED, jaws, pod, trio, twine } from '../climber.ts';
import type { EntityDrawing } from '../drawing.ts';
import { INK, SIGNS, type Color } from '../palette.ts';
import { cycle, film, shadow, wave, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// A snake: a coil of twisted stalks on the ground, a long neck, and a pod for a head. It looks to the right.

const SIZE = { width: 120, height: 90 };
const [X, Y] = [50, 78];
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

interface Doing {
  late?: number;
  /** Pixels that its head is ahead of its place, and over the coil. */
  ahead?: number;
  high?: number;
  open?: number;
  eyes?: Color | null;
}
function bean({ late = 0, ahead = 4, high = 38, open = 0.15, eyes = SIGNS.plantEye }: Doing = {}): Required<Pose> {
  const body = blank(),
    glow = blank();
  const sway = wave(late) * 2;
  // Its coil: three turns, each one smaller and higher.
  for (const [r, up] of [
    [15, 3],
    [11, 8],
  ] as const) {
    const at = (a: number): [number, number] => [X - 2 + Math.cos(a * Math.PI * 2) * r + sway * 0.2 * up * 0.2, Y - up + Math.sin(a * Math.PI * 2) * r * 0.36];
    twine(body, [at(0.5), [X - r - 2, Y - up - r * 0.75], [X + r - 2, Y - up - r * 0.75], at(1)], 2.6, 3, late, SPECKLED);
    twine(body, [at(0), [X + r - 2, Y - up + r * 0.7], [X - r - 2, Y - up + r * 0.7], at(0.5)], 3, 4, late, SPECKLED);
  }
  const head = { x: X + ahead + sway, y: Y - high };
  twine(
    body,
    [
      [X - 4, Y - 9],
      [X - 20 - ahead * 0.3, Y - 14 - high * 0.35],
      [X + 12 - ahead * 0.4, Y - high * 0.7],
      [X - 12 + ahead * 0.5 + sway, Y - high - 6],
      [head.x - 3, head.y],
    ],
    3,
    5,
    late * 0.5,
    SPECKLED,
  );
  trio(body, X - 10 + sway * 0.6, Y - 14 - high * 0.22, 3.4, -0.1);
  trio(body, X + 5 + sway * 0.6, Y - 8 - high * 0.36, 3, 0.1);
  pod(body, X - 9 + sway * 0.4, Y - 12 - high * 0.3, -4, 9);
  jaws(body, glow, { x: head.x, y: head.y, size: 1.15, open, eyes });
  // Its crest: a leaf at each side of its brow.
  trio(body, head.x - 5, head.y - 5, 3.2, wave(late) * 0.04);
  return { ground: shadow(blank(), X, Y, 19), body, glow };
}
export default {
  pack: 'awakened',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    walk: film(cycle(4, (late) => bean({ late, high: 37 + wave(late + 0.2) * 2 })), { ticks: 4, loop: true }),
    lash: film(
      [
        bean({ ahead: -3, high: 34, late: 0 }),
        bean({ ahead: -9, high: 42, open: 0.4, late: 0.3, eyes: SIGNS.spark }),
        bean({ ahead: -10, high: 43, open: 0.5, late: 0.6, eyes: SIGNS.spark }),
        bean({ ahead: 40, high: 16, open: 1, late: 0.8, eyes: SIGNS.spark }),
        bean({ ahead: 36, high: 15, open: 0, late: 0.9 }),
        bean({ ahead: 14, high: 32, open: 0.1, late: 1.1 }),
      ],
      { ticks: [3, 5, 6, 3, 4, 4], impact: 3 },
    ),
  },
} satisfies EntityDrawing;
