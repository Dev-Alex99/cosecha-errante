import type { EntityDrawing } from '../drawing.ts';
import { GATE_FEET, GATE_SIZE, gate } from '../village/walkway.ts';

const lit = gate(true);

const drawing: EntityDrawing = {
  pack: 'village',
  size: GATE_SIZE,
  feet: GATE_FEET,
  clips: {
    out: { ticks: 1, body: gate(false).body.on },
    lit: { ticks: 1, body: lit.body.on, glow: lit.glow.on },
  },
};
export default drawing;
