import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { INK, RAMPS, SIGNS } from '../palette.ts';
import { Sketch } from '../sketch.ts';

// The one that lives on the windowsill of the inn, upstairs: curled up by day, and at night it sits and looks.

const SIZE = { width: 30, height: 34 };
const X = 15,
  Y = 20;
const FUR = RAMPS.basalt.slice(0, 4);
const EDGE = { edge: INK } as const;

/** `breath`: how much higher its back is. */
function asleep(breath: number): Sketch {
  const on = new Sketch(SIZE.width, SIZE.height);
  on.ball(X, Y - 3 - breath / 2, 6.2, 3.4 + breath / 2, FUR, EDGE);
  on.ball(X - 4.5, Y - 3.4, 2.8, 2.4, FUR, EDGE);
  on.dot(X - 6, Y - 6, FUR[2]).dot(X - 3, Y - 6, FUR[2]);
  on.tube(
    [
      [X + 5, Y - 2],
      [X + 1, Y - 0.5],
      [X - 3, Y - 0.5],
    ],
    [1.2, 0.9],
    FUR,
  );
  return on;
}
/** `tail`: from one side to the other, hanging off the sill. */
function sits(tail: number): { body: Sketch; glow: Sketch } {
  const body = new Sketch(SIZE.width, SIZE.height),
    glow = new Sketch(SIZE.width, SIZE.height);
  body.tube(
    [
      [X + 3, Y - 1],
      [X + 5, Y + 4],
      [X + 5 + 2.5 * tail, Y + 8],
    ],
    [1.1, 0.9],
    FUR,
    EDGE,
  );
  body.ball(X + 1, Y - 4, 3.8, 4.4, FUR, EDGE);
  body.ball(X - 1, Y - 9.5, 3.4, 3, FUR, EDGE);
  for (const k of [-3, 1])
    body.poly(
      [
        [X + k - 1, Y - 11],
        [X + k, Y - 15],
        [X + k + 2, Y - 11],
      ],
      FUR[2],
      EDGE,
    );
  body.ball(X - 1, Y - 9.5, 2.8, 2.4, FUR);
  glow.dot(X - 3, Y - 10, SIGNS.eye).dot(X, Y - 10, SIGNS.eye);
  return { body, glow };
}
const SWINGS = [-1, -0.3, 0.6, 1, 0.6, -0.3].map(sits);

const drawing: EntityDrawing = {
  pack: 'guests',
  size: SIZE,
  feet: { x: X, y: Y },
  clips: {
    asleep: { ticks: [34, 30], loop: true, body: [asleep(0), asleep(1)] },
    sits: {
      ticks: [26, 4, 4, 18, 4, 4],
      loop: true,
      body: SWINGS.map(({ body }) => body),
      glow: SWINGS.map(({ glow }) => glow),
    } satisfies ClipDrawing,
  },
};
export default drawing;
