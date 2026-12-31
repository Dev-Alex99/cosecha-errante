import type { BuildingDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/** Its upgrades give something and take something (`crafted`), and are offered among the rest from the next sap on. */
export const workshop: BuildingDef = {
  name: 'Taller',
  at: { x: 850, y: 20 },
  walls: { left: 805, right: 891, top: -16, bottom: 8 },
  levels: [
    { needs: { [Crop.Corn]: 5, [Crop.Chili]: 3, [Crop.Pumpkin]: 1 }, adds: { crafts: 1 } },
    { needs: { [Crop.Corn]: 7, [Crop.Chili]: 5, [Crop.Pumpkin]: 2 }, adds: { crafts: 1 } },
  ],
};
