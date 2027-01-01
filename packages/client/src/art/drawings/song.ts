import type { EntityDrawing } from '../drawing.ts';
import { INK, RAMPS } from '../palette.ts';
import { film } from '../parts.ts';
import { Sketch } from '../sketch.ts';

// What is seen of a song: its notes go up from whoever sings, and lie around on the floor as far as it is heard. Of the
// green of still water: nothing that warns is like it.

const SIDE = 11;
const [, , TUNE, LIGHT] = RAMPS.stream;
const blank = (): Sketch => new Sketch(SIDE, SIDE);
const head = (sketch: Sketch, x: number, y: number): Sketch => sketch.rect(x, y, 3, 2, LIGHT).dot(x, y + 1, TUNE);

const quaver = head(blank(), 3, 7).rect(5, 2, 1, 6, LIGHT).rect(6, 2, 1, 2, LIGHT).dot(7, 4, TUNE);
const pair = head(head(blank(), 1, 7), 6, 6)
  .rect(3, 2, 1, 6, LIGHT)
  .rect(8, 1, 1, 6, LIGHT)
  .rect(3, 1, 6, 2, LIGHT);
const icon = (sketch: Sketch) => film([{ body: sketch }], { ticks: 1 });

export default {
  pack: 'guests',
  size: { width: SIDE, height: SIDE },
  feet: { x: 5, y: 9 },
  outline: INK,
  clips: { quaver: icon(quaver), pair: icon(pair) },
} satisfies EntityDrawing;
