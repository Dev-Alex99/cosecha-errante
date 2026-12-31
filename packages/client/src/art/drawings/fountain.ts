import type { EntityDrawing } from '../drawing.ts';
import { film } from '../parts.ts';
import { running } from '../village/props.ts';
import { FOUNTAIN_FEET, FOUNTAIN_SIZE, fountain } from '../village/signs.ts';

const { body, ground } = fountain();
const { width, height } = FOUNTAIN_SIZE,
  { x, y } = FOUNTAIN_FEET;

const drawing: EntityDrawing = {
  pack: 'village',
  size: FOUNTAIN_SIZE,
  feet: FOUNTAIN_FEET,
  clips: {
    dry: { ticks: 1, ground: ground.on, body: body.on },
    runs: film(
      [0, 0.25, 0.5, 0.75].map((t) => ({ ground: ground.on, body: running(width, height, x, y, t).on })),
      { ticks: 4, loop: true },
    ),
  },
};
export default drawing;
