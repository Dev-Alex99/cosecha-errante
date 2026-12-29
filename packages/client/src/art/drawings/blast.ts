import { blast } from '../blast.ts';
import type { EntityDrawing } from '../drawing.ts';

// That of a pumpkin with a heavier pulp: 58 pixels. It comes later than the usual one because it takes an upgrade.

const SIDE = 136;

export default {
  pack: 'awakened',
  size: { width: SIDE, height: SIDE },
  feet: { x: SIDE / 2, y: SIDE / 2 },
  clips: { wide: blast(SIDE, 58) },
} satisfies EntityDrawing;
