import type { EntityDrawing } from '../drawing.ts';
import { WEAVE, weave } from '../entrance/small.ts';

const melts = (high: number) => ({ ticks: 1, loop: true, body: weave(high) }) as const;

/** How one color of a sky becomes the next one, by how high it does it. */
export default {
  pack: 'entrance',
  size: WEAVE,
  feet: { x: 0, y: WEAVE.height },
  clips: { low: melts(12), middle: melts(24), high: melts(48) },
} satisfies EntityDrawing;
