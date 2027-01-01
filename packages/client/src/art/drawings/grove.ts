import type { EntityDrawing } from '../drawing.ts';
import { STRIP, grove } from '../entrance/lands.ts';

// Where the hill gets up. The rest of the lands that it goes through come later.

export default {
  pack: 'entrance',
  size: STRIP,
  feet: { x: 0, y: 118 },
  clips: { trees: { ticks: 1, loop: true, body: grove() } },
} satisfies EntityDrawing;
