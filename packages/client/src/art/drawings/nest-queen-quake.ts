import type { EntityDrawing } from '../drawing.ts';
import { quake, sideOf } from '../quaking.ts';

// Where the two blades of the Queen of the nest go into the ground: it opens from one to the other, and up to 66 pixels.

const BLADES = { reach: 66, more: 1, size: 1.3, from: 44 };
const side = sideOf(BLADES);

export default {
  pack: 'boss',
  size: { width: side, height: side },
  feet: { x: side / 2, y: side / 2 },
  clips: { slam: quake(BLADES) },
} satisfies EntityDrawing;
