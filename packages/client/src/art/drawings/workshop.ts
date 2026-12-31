import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { DOOR, HOUSE } from '../village/walls.ts';
import { workshop } from '../village/workshop.ts';

const still = (stage: Parameters<typeof workshop>[0], rich = false): ClipDrawing => {
  const { ground, body, glow } = workshop(stage, rich);
  return { ticks: 1, ground: ground.on, body: body.contour().on, glow: glow.on };
};

// As those of the granary and the lookout.
const drawing: EntityDrawing = {
  pack: 'village',
  size: HOUSE,
  feet: DOOR,
  clips: { ruin: still('ruin'), first: still('done'), second: still('done', true) },
};
export default drawing;
