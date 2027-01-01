import type { EntityDrawing } from '../drawing.ts';
import { SUN, sun } from '../entrance/small.ts';

export default {
  pack: 'entrance',
  size: SUN,
  feet: { x: SUN.width / 2, y: SUN.height / 2 },
  clips: { disc: { ticks: 1, loop: true, body: sun() } },
} satisfies EntityDrawing;
