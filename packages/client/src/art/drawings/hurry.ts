import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { around, film, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What the beast raises while it hurries, from where its foot lands. It never does before eating a chilli.

const SIZE = { width: 100, height: 92 };
const [X, Y] = [50, 54];

/** Clouds that open around its foot, and get thinner. */
const cloud = (t: number): Pose => ({
  body: around(12, 0.05).reduce(
    (body, turn, i) => {
      const angle = turn * Math.PI * 2,
        out = 25 + 13 * (1 - (1 - t) ** 2) + (i % 3) * 2,
        size = [7, 5, 6][i % 3] * (1 - t * 0.75);
      const x = X + Math.cos(angle) * out,
        y = Y - 6 + Math.sin(angle) * out * 0.85 - t * 5;
      return body.ball(x, y, size, size * 0.7, RAMPS.soil.slice(3));
    },
    new Sketch(SIZE.width, SIZE.height),
  ),
});

export default {
  pack: 'day',
  size: SIZE,
  feet: { x: X, y: Y },
  outline: INK,
  clips: {
    dust: film([0.05, 0.3, 0.6, 0.9].map(cloud), { ticks: [2, 3, 4, 5], outline: false }),
  },
} satisfies EntityDrawing;
