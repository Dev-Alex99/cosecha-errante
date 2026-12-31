import type { EntityDrawing } from '../drawing.ts';
import { SIZE, walkway } from '../village/walkway.ts';

const { boards, roots } = walkway();

const drawing: EntityDrawing = {
  pack: 'village',
  size: SIZE,
  // The game cuts it from its corner, one board after another.
  feet: { x: 0, y: 0 },
  clips: {
    boards: { ticks: 1, outline: false, body: boards.on },
    roots: { ticks: 1, outline: false, body: roots.on },
  },
};
export default drawing;
