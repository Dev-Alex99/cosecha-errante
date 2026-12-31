import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { granary } from '../village/granary.ts';
import { DOOR, HOUSE, type Stage } from '../village/walls.ts';

const still = (stage: Stage): ClipDrawing => {
  const { ground, body, glow } = granary(stage);
  return { ticks: 1, ground: ground.on, body: body.contour().on, glow: glow.on };
};

// The levels in between, and how it goes from one to the next, are still to be drawn (issue #164).
const drawing: EntityDrawing = {
  pack: 'village',
  provisional: true,
  size: HOUSE,
  feet: DOOR,
  clips: { ruin: still('ruin'), first: still('half'), second: still('half'), third: still('done') },
};
export default drawing;
