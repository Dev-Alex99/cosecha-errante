import type { EntityDrawing } from '../drawing.ts';
import { BLADES, blades } from '../entrance/lands.ts';

export default {
  pack: 'entrance',
  size: BLADES,
  feet: { x: 0, y: BLADES.height },
  clips: { row: { ticks: 1, loop: true, body: blades() } },
} satisfies EntityDrawing;
