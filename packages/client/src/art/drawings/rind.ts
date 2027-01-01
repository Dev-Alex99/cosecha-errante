import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { film, star } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The piece of pumpkin that goes around whoever has eaten one, until it takes a blow: with no fuse, or it would be a bomb.

const SIZE = { width: 24, height: 24 };
const X = 12,
  Y = 12;
const RIND = RAMPS.pumpkin;

/** `shines`: how far the light has gone over it, or null. */
function plate(shines: number | null): { body: Sketch; glow: Sketch } {
  const body = new Sketch(SIZE.width, SIZE.height),
    glow = new Sketch(SIZE.width, SIZE.height);
  body.ball(X, Y, 7, 6, RIND.slice(1), { edge: INK });
  // Its ribs.
  for (const [dx, up, down] of [
    [-4, 3, 3],
    [0, 5, 5],
    [4, 3, 3],
  ] as const)
    body.rect(X + dx, Y - up, 1, up + down, RIND[1]);
  body.tube(
    [
      [X, Y - 5],
      [X + 2, Y - 8],
    ],
    [1.4, 1],
    RAMPS.leaf.slice(1, 4),
    { edge: INK },
  );
  if (shines !== null) star(glow, X - 4 + shines * 4, Y - 3 + shines * 2, 2, SIGNS.flash);
  return { body, glow };
}

const drawing: EntityDrawing = {
  pack: 'guests',
  size: SIZE,
  feet: { x: X, y: Y + 6 },
  clips: { guards: film([plate(null), plate(0), plate(1), plate(2)], { ticks: [22, 3, 3, 3], loop: true }) },
};
export default drawing;
