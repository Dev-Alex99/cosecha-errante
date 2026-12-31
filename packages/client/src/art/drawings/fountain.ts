import type { EntityDrawing } from '../drawing.ts';
import { FOUNTAIN_FEET, FOUNTAIN_SIZE, fountain } from '../village/signs.ts';

const { body, ground } = fountain();

const drawing: EntityDrawing = {
  pack: 'village',
  size: FOUNTAIN_SIZE,
  feet: FOUNTAIN_FEET,
  clips: { dry: { ticks: 1, ground: ground.on, body: body.on } },
};
export default drawing;
