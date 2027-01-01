import type { EntityDrawing } from '../drawing.ts';
import { NEAR, pillar } from '../entrance/lands.ts';

export default {
  pack: 'vistas',
  size: NEAR,
  feet: { x: 125, y: 400 },
  clips: { trunk: { ticks: 1, loop: true, body: pillar() } },
} satisfies EntityDrawing;
