import type { UpgradeDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/** From two seconds on fire to three. */
export const longEmber: UpgradeDef = {
  name: 'Brasa larga',
  family: 'weapon',
  crop: Crop.Chili,
  stats: { burnTicks: 1.5 },
};
