import type { EntityDrawing } from '../drawing.ts';
import { FROM, PUFF, dust } from '../entrance/small.ts';

export default {
  pack: 'entrance',
  size: PUFF,
  feet: FROM,
  clips: { earth: { ticks: [2, 3, 4, 4, 5, 5], body: [0.08, 0.24, 0.42, 0.58, 0.74, 0.88].map((t) => dust(t)) } },
} satisfies EntityDrawing;
