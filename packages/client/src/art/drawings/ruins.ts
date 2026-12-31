import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { inn } from '../village/inn.ts';
import { lookout } from '../village/lookout.ts';
import { seedhouse } from '../village/seedhouse.ts';
import { DOOR, HOUSE, type Built, type Stage } from '../village/walls.ts';
import { workshop } from '../village/workshop.ts';

// What is left of those that nobody can rebuild yet (issue #166).

const ruin = (make: (stage: Stage) => Built): ClipDrawing => {
  const { ground, body } = make('ruin');
  return { ticks: 1, ground: ground.on, body: body.contour().on };
};

const drawing: EntityDrawing = {
  pack: 'village',
  size: HOUSE,
  feet: DOOR,
  clips: { seedhouse: ruin(seedhouse), workshop: ruin(workshop), inn: ruin(inn), lookout: ruin(lookout) },
};
export default drawing;
