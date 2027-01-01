import type { EntityDrawing } from '../drawing.ts';
import { BANK, cloud, clouds } from '../entrance/small.ts';

export default {
  pack: 'entrance',
  size: BANK,
  feet: { x: 0, y: BANK.height },
  clips: {
    bank: { ticks: 1, loop: true, body: clouds() },
    small: { ticks: 1, loop: true, body: cloud(0) },
    long: { ticks: 1, loop: true, body: cloud(2) },
  },
} satisfies EntityDrawing;
