import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, type Color } from '../palette.ts';
import { film, type Pose } from '../parts.ts';
import { dice } from '../rock.ts';
import { Sketch } from '../sketch.ts';

// The ground that opens where the Rescoldo hits it: cracks full of fire that go out from under its fist and close.

const { lava: LAVA } = RAMPS;
const SIZE = { width: 148, height: 104 },
  FEET = { x: 74, y: 52 },
  /** How far under the middle of the blow it opens: at the feet of whoever hits, and not behind them. */
  AHEAD = 14;
/** Seen from above, as the ring that warns of it, but a bit from the side. */
const FLAT = 0.68;
const RAYS = 9;

/** Every ray of them, from the middle: each one breaks to one side and to the other, and some of them in two. */
function rays(on: Sketch, long: number, wide: number, colors: readonly Color[]): Sketch {
  for (const [i, color] of colors.entries())
    for (let ray = 0; ray < RAYS; ray++) {
      const turn = ((ray + 0.5 + (dice(ray, 1) - 0.5) * 0.6) / RAYS) * Math.PI * 2;
      const far = (44 + dice(ray, 2) * 27) * long;
      const at = (part: number, aside: number): [number, number] => [
        FEET.x + Math.cos(turn + aside) * far * part,
        FEET.y + Math.sin(turn + aside) * far * part * FLAT,
      ];
      const thick = wide * (1 - i / colors.length);
      // To one side and to the other, in straight pieces.
      const corners = [0.1, 0.28, 0.44, 0.6, 0.78, 1].map((part, n) =>
        at(part, ((n % 2 ? 1 : -1) * (0.08 + dice(ray, n + 3) * 0.2)) / (0.6 + part)),
      );
      for (let n = 1; n < corners.length; n++) {
        const from = thick * (1 - (n - 1) / 6),
          to = n === corners.length - 1 ? 0.4 : thick * (1 - n / 6);
        on.tube([corners[n - 1], corners[n]], [from, to], [color]);
      }
      if (ray % 2) on.tube([corners[2], at(0.8, 0.42)], [thick * 0.6, 0.4], [color]);
    }
  return on;
}
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);
/** How far it has got, how wide it is, and what burns in it, from its edge to its middle. */
const opens = (long: number, wide: number, fire: readonly Color[]): Pose => ({
  ground: rays(blank(), long, wide + 1.1, [INK]),
  glow: rays(blank(), long * 0.94, wide, fire),
});

export default {
  pack: 'molten',
  size: SIZE,
  feet: { x: FEET.x, y: FEET.y - AHEAD },
  clips: {
    opens: film(
      [
        opens(0.6, 3, [LAVA[3], LAVA[4]]),
        opens(1, 2.9, [LAVA[2], LAVA[3], LAVA[4]]),
        opens(1, 2.3, [LAVA[2], LAVA[3], LAVA[4]]),
        opens(1, 1.7, [LAVA[1], LAVA[2], LAVA[3]]),
        opens(1, 1.1, [LAVA[1], LAVA[2]]),
        opens(0.96, 0.6, [LAVA[0]]),
      ],
      { ticks: [2, 4, 7, 9, 10, 12] },
    ),
  },
} satisfies EntityDrawing;
