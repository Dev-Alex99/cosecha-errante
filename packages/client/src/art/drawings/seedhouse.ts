import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { seedhouse } from '../village/seedhouse.ts';
import { DOOR, HOUSE, type Built, type Stage } from '../village/walls.ts';

// Nobody can rebuild it yet (issue #166): this is what is left of it.

const ruin = (make: (stage: Stage) => Built): ClipDrawing => {
  const { ground, body } = make('ruin');
  return { ticks: 1, ground: ground.on, body: body.contour().on };
};

const drawing: EntityDrawing = {
  pack: 'village',
  size: HOUSE,
  feet: DOOR,
  clips: { ruin: ruin(seedhouse) },
};
export default drawing;
