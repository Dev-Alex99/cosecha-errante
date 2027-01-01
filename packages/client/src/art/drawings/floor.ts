import type { EntityDrawing } from '../drawing.ts';
import { GROUND, cinders, drifts } from '../entrance/lands.ts';

const still = { ticks: 1, loop: true } as const;
export default {
  pack: 'vistas',
  size: GROUND,
  feet: { x: 0, y: 0 },
  clips: { cinders: { ...still, body: cinders() }, drifts: { ...still, body: drifts() } },
} satisfies EntityDrawing;
