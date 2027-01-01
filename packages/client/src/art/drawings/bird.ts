import type { EntityDrawing } from '../drawing.ts';
import { BIRD, PERCH, bird } from '../entrance/small.ts';
import { INK } from '../palette.ts';

export default {
  pack: 'entrance',
  size: BIRD,
  feet: PERCH,
  outline: INK,
  clips: {
    perch: { ticks: [22, 5, 9, 5], loop: true, body: [bird(null), bird(null, 1), bird(null, 3), bird(null, 1)] },
    fly: { ticks: 2, loop: true, body: [bird(1), bird(0.3), bird(-0.8), bird(0)] },
  },
} satisfies EntityDrawing;
