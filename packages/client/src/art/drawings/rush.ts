import type { EntityDrawing } from '../drawing.ts';
import { SIGNS } from '../palette.ts';
import { film } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// Where a charge of the Queen ends: the marks of her two horns and her blades, that open from the middle.

const SIZE = { width: 60, height: 44 };
const [X, Y] = [30, 22];

/** `open`: from 0 to 1. */
function gouges(open: number): Sketch {
  const sketch = new Sketch(SIZE.width, SIZE.height);
  for (const [dx, long, bow] of [
    [-13, 9, -3],
    [-4.5, 13, -1],
    [4.5, 13, 1],
    [13, 9, 3],
  ]) {
    const half = long * open;
    for (const [wide, color] of [
      [2.6, SIGNS.dangerEdge],
      [1.5, SIGNS.danger],
    ] as const)
      sketch.tube(
        [
          [X + dx - bow * 0.4, Y - half],
          [X + dx + bow, Y],
          [X + dx - bow * 0.4, Y + half],
        ],
        [0.3, wide, 0.3],
        [color],
      );
  }
  return sketch;
}

export default {
  pack: 'pass',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    // They come out of the ground one step at a time, and beat at the end.
    mark: film(
      [0.5, 0.6, 0.7, 0.85, 1, 0.86, 1].map((open) => ({ body: gouges(open) })),
      { ticks: [4, 4, 4, 4, 4, 5, 5], impact: 6, outline: false },
    ),
  },
} satisfies EntityDrawing;
