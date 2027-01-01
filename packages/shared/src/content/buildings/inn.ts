import type { BuildingDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/** Somebody else to go as, with each level: see `GUESTS`. It gives nothing to the shell, and none of them is stronger. */
export const inn: BuildingDef = {
  name: 'Posada',
  at: { x: 716, y: -34 },
  walls: { left: 675, right: 760, top: -72, bottom: -48 },
  levels: [
    { needs: { [Crop.Corn]: 5, [Crop.Chili]: 3, [Crop.Pumpkin]: 2 }, adds: {} },
    { needs: { [Crop.Corn]: 8, [Crop.Chili]: 5, [Crop.Pumpkin]: 3 }, adds: {} },
  ],
};
