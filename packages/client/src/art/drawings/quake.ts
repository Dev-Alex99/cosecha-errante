import type { EntityDrawing } from '../drawing.ts';
import { quake, sideOf } from '../quaking.ts';

// Where the fists of a pumpkin land.

const FISTS = { reach: 46 };
const side = sideOf(FISTS);

export default {
  pack: 'awakened',
  size: { width: side, height: side },
  feet: { x: side / 2, y: side / 2 },
  clips: { slam: quake(FISTS) },
} satisfies EntityDrawing;
