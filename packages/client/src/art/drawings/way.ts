import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { Sketch } from '../sketch.ts';

// The way to the village.

const { root: WOOD, straw: STRAW, chili: ROOF, linen: LINEN } = RAMPS;
const SIZE = { width: 58, height: 58 };
const MIDDLE = 29;

/** A board that ends in a point, turned towards where the village is. The house on it always stands. */
function board(turn: number): Sketch {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const at = (ahead: number, aside: number): [number, number] => [
    MIDDLE + cos * ahead - sin * aside,
    MIDDLE + sin * ahead + cos * aside,
  ];
  return new Sketch(SIZE.width, SIZE.height)
    .poly([at(-17, -11), at(12, -11), at(25, 0), at(12, 11), at(-17, 11)], INK)
    .poly([at(-15, -9), at(11, -9), at(22, 0), at(11, 9), at(-15, 9)], WOOD[2])
    .poly([at(-15, -9), at(11, -9), at(13, -7), at(-15, -7)], WOOD[3])
    .poly([at(13, -5), at(19, 0), at(13, 5)], STRAW[4])
    .rect(MIDDLE - 9, MIDDLE - 1, 12, 7, INK)
    .rect(MIDDLE - 8, MIDDLE - 1, 10, 6, LINEN[3])
    .rect(MIDDLE - 4, MIDDLE + 1, 3, 4, INK)
    .poly(
      [
        [MIDDLE - 12, MIDDLE],
        [MIDDLE - 3, MIDDLE - 9],
        [MIDDLE + 6, MIDDLE],
      ],
      INK,
    )
    .poly(
      [
        [MIDDLE - 9, MIDDLE - 1],
        [MIDDLE - 3, MIDDLE - 7],
        [MIDDLE + 3, MIDDLE - 1],
      ],
      ROOF[2],
    );
}

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIZE,
  feet: { x: MIDDLE, y: MIDDLE },
  // At the edge of the screen: the village is up there, straight ahead or down there.
  clips: { sign: { ticks: 1, outline: false, body: [-1, 0, 1].map((turn) => board((turn * Math.PI) / 4)) } },
};
export default drawing;
