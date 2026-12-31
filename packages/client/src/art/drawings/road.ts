import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { film } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// The picture of each land, on its card, when the team says where to go from the village. As big as those of the shell.

const SIDE = 18;
const M = SIDE / 2;
const { fire: FIRE, ash: ASH, ice: ICE, leaf: LEAF, stem: STEM, root: WOOD, shell: STONE } = RAMPS;
const blank = (): Sketch => new Sketch(SIDE, SIDE);

/** A mountain that throws fire, and what runs down it. */
const volcano = blank()
  .ball(M, 2.6, 3.4, 2.6, FIRE.slice(1))
  .poly(
    [
      [0, 17],
      [6, 5],
      [12, 5],
      [18, 17],
    ],
    ASH[1],
    { edge: INK },
  )
  .poly(
    [
      [2, 16],
      [6.6, 6],
      [9, 6],
      [7, 16],
    ],
    ASH[2],
  )
  .rect(6, 5, 6, 1, FIRE[3])
  .rect(8, 6, 2, 3, FIRE[2])
  .rect(9, 9, 2, 3, FIRE[2])
  .rect(8, 12, 2, 2, FIRE[1])
  .rect(7, 14, 4, 3, FIRE[2])
  .rect(8, 15, 2, 2, FIRE[3])
  .rect(3, 2, 1, 1, FIRE[3])
  .rect(14, 1, 1, 1, FIRE[2]);

/** Two peaks with snow, and the ice under them. */
const ice = blank()
  .poly(
    [
      [0, 15],
      [6, 3],
      [12, 15],
    ],
    ICE[1],
    { edge: INK },
  )
  .poly(
    [
      [7, 15],
      [13, 6],
      [18, 15],
    ],
    ICE[0],
    { edge: INK },
  )
  .poly(
    [
      [3.4, 8.5],
      [6, 3],
      [8.8, 8.5],
      [7, 7.6],
      [5.6, 9.6],
    ],
    ICE[3],
  )
  .poly(
    [
      [10.8, 9.4],
      [13, 6],
      [15.4, 10],
      [13.4, 9.2],
    ],
    ICE[3],
  )
  .rect(0, 14, 18, 3, ICE[2])
  .rect(2, 15, 6, 1, ICE[3])
  .rect(11, 16, 5, 1, ICE[3])
  .rect(1, 2, 1, 1, ICE[3])
  .rect(15, 1, 1, 1, ICE[3])
  .rect(10, 1, 1, 1, ICE[3]);

/** A tree by the way. */
const forest = blank()
  .rect(8, 11, 3, 6, WOOD[2])
  .ball(5.4, 8.6, 4.4, 3.8, LEAF)
  .ball(12.8, 8.6, 4.4, 3.8, LEAF)
  .ball(M, 5.6, 5.2, 4.6, LEAF)
  .rect(2, 16, 14, 1, STEM[2])
  .rect(12, 14, 3, 2, STONE[3]);

const framed = (sketch: Sketch): Sketch => new Sketch(SIDE + 2, SIDE + 2).add(sketch, 1, 1);
const icon = (sketch: Sketch) => film([{ body: framed(sketch) }], { ticks: 1 });
export default {
  pack: 'village',
  size: { width: SIDE + 2, height: SIDE + 2 },
  feet: { x: M + 1, y: SIDE + 1 },
  outline: INK,
  clips: { forest: icon(forest), volcano: icon(volcano), ice: icon(ice) },
} satisfies EntityDrawing;
