import type { EntityDrawing } from '../drawing.ts';
import { RAMPS } from '../palette.ts';
import { PETALS, blossom, film, type Petals, type Pose } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What the shell weaves around each thing that a boss leaves, which waits there until the beast leaves the village: blades
// of grass that hold it and three flowers. Once it has opened nothing of it moves.

const SIZE = { width: 40, height: 36 };
const [X, Y] = [20, 24];
const { grass: GRASS } = RAMPS;
const blank = (): Sketch => new Sketch(SIZE.width, SIZE.height);

/** Of each blade: where it is born, and where its tip gets to. They lean out, to leave room for the fruit. */
const BLADES = [
  [-4, -2, -9, -12],
  [4, -2, 9, -11],
  [-7, 0, -14, -8],
  [7, 0, 14, -7],
  [-8, 2, -15, -2],
  [8, 2, 15, -1],
] as const;
const FLOWERS: readonly (readonly [number, number, Petals])[] = [
  [-11, 1, PETALS.white],
  [11, 2, PETALS.gold],
  [0, 5, PETALS.pink],
];

/** `open`: from 0 to 1, and over it for a moment. */
function wreath(open: number): Pose {
  const body = blank();
  for (const [x, y, tipX, tipY] of BLADES) {
    const tip = [X + x + (tipX - x) * open, Y + y + (tipY - y) * open] as const;
    body.tube(
      [[X + x, Y + y], [(X + x + tip[0]) / 2 + Math.sign(x), (Y + y + tip[1]) / 2], tip],
      [1.6, 1.3, 0.5],
      [GRASS[1], GRASS[2], GRASS[3]],
      { edge: GRASS[0] },
    );
  }
  for (const [dx, dy, petals] of FLOWERS) body.add(blossom(blank(), X + dx, Y + dy, open, petals));
  return { body };
}

export default {
  pack: 'pass',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    opens: film(
      [0.3, 0.6, 0.85, 1.15, 1].map((open) => wreath(open)),
      { ticks: [3, 3, 3, 4, 3], outline: false },
    ),
  },
} satisfies EntityDrawing;
