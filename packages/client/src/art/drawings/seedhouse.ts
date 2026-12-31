import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { seedhouse } from '../village/seedhouse.ts';
import { DOOR, HOUSE } from '../village/walls.ts';

const still = (stage: Parameters<typeof seedhouse>[0]): ClipDrawing => {
  const { ground, body, glow } = seedhouse(stage);
  return { ticks: 1, ground: ground.on, body: body.contour().on, glow: glow.on };
};

// As that of the granary: how it goes from one to the other is in `RAISED` (entities/raised.ts).
const drawing: EntityDrawing = {
  pack: 'village',
  size: HOUSE,
  feet: DOOR,
  clips: { ruin: still('ruin'), first: still('done') },
};
export default drawing;
