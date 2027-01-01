import type { ClipDrawing, EntityDrawing } from '../drawing.ts';
import { inn, innFirst } from '../village/inn.ts';
import { DOOR, HOUSE, type Built } from '../village/walls.ts';

const still = ({ ground, body, glow }: Built): ClipDrawing => ({
  ticks: 1,
  ground: ground.on,
  body: body.contour().on,
  glow: glow.on,
});

// As that of the granary: how it goes from one to the other is in `RAISED` (entities/raised.ts).
const drawing: EntityDrawing = {
  pack: 'village',
  size: HOUSE,
  feet: DOOR,
  clips: { ruin: still(inn('ruin')), first: still(innFirst()), second: still(inn('done')) },
};
export default drawing;
