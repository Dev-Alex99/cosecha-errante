import type { EntityDrawing } from '../drawing.ts';
import { STRIP, crags, firs } from '../entrance/lands.ts';

const still = { ticks: 1, loop: true } as const;
export default {
  pack: 'vistas',
  size: STRIP,
  feet: { x: 0, y: 118 },
  clips: { crags: { ...still, body: crags() }, firs: { ...still, body: firs() } },
} satisfies EntityDrawing;
