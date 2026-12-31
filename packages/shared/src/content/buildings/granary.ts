import type { BuildingDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/** One unit more in the store for each level: at once, and from the start of the journeys that come after. */
export const granary: BuildingDef = {
  name: 'Granero',
  at: { x: 578, y: 22 },
  walls: { left: 541, right: 641, top: -14, bottom: 10 },
  levels: [
    { needs: { [Crop.Corn]: 3, [Crop.Chili]: 2, [Crop.Pumpkin]: 1 }, adds: { barn: 1 } },
    { needs: { [Crop.Corn]: 6, [Crop.Chili]: 3, [Crop.Pumpkin]: 2 }, adds: { barn: 1 } },
    { needs: { [Crop.Corn]: 9, [Crop.Chili]: 5, [Crop.Pumpkin]: 3 }, adds: { barn: 1 } },
  ],
};
