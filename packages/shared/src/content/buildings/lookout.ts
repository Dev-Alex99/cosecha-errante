import type { BuildingDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/**
 * From up there the other lands are seen: with its first level, the team says which of those that are left is the next one.
 * It gives nothing else, so that no journey is easier for it.
 */
export const lookout: BuildingDef = {
  name: 'Mirador',
  at: { x: 890, y: 34 },
  walls: null,
  levels: [{ needs: { [Crop.Corn]: 4, [Crop.Chili]: 3, [Crop.Pumpkin]: 1 }, adds: { roads: 1 } }],
};
