import type { UpgradeDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/** They cry over the farm: whatever is dry under their tears is watered and comes up half grown, and nobody is held there for as long. */
export const waterTears: UpgradeDef = {
  name: 'Llanto que riega',
  family: 'farm',
  crop: Crop.Onion,
  crafted: 2,
  stats: { tearWater: 1.35, tearTicks: 0.5 },
};
