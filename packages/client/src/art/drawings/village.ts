import type { EntityDrawing } from '../drawing.ts';
import { hill } from '../village/hill.ts';

// The land of the village, from the middle of the back of the beast that it stands on.

const { body, size, feet } = hill();

const village: EntityDrawing = {
  pack: 'village',
  size,
  feet,
  clips: { hill: { ticks: 1, outline: false, body } },
};
export default village;
