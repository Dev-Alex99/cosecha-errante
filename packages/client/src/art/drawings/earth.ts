import type { EntityDrawing } from '../drawing.ts';
import { CLOD, clod } from '../entrance/small.ts';
import { INK } from '../palette.ts';

export default {
  pack: 'entrance',
  size: CLOD,
  feet: { x: 10, y: 9 },
  outline: INK,
  clips: { clod: { ticks: 1, body: [clod(7), clod(5), clod(3.4), clod(2.2)] } },
} satisfies EntityDrawing;
