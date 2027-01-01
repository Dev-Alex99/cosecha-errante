import type { EntityDrawing } from '../drawing.ts';
import { GROUND, meadow } from '../entrance/lands.ts';

export default {
  pack: 'entrance',
  size: GROUND,
  feet: { x: 0, y: 0 },
  clips: { grass: { ticks: 1, loop: true, body: meadow() } },
} satisfies EntityDrawing;
