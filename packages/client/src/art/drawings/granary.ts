import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { granary } from '../village/granary.ts';
import { DOOR, HOUSE } from '../village/walls.ts';

const still = (stage: Parameters<typeof granary>[0]): ClipDrawing => {
  const { ground, body, glow } = granary(stage);
  return { ticks: 1, ground: ground.on, body: body.contour().on, glow: glow.on };
};

// How it goes from one level to the next is told by `RAISED` (entities/raised.ts), piece by piece.
const drawing: EntityDrawing = {
  pack: 'village',
  size: HOUSE,
  feet: DOOR,
  clips: { ruin: still('ruin'), first: still('shed'), second: still('half'), third: still('done') },
};
export default drawing;
