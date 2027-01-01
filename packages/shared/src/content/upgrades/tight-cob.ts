import type { UpgradeDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/** The six grains go one behind the other, further and harder: all for whoever is in front, and nobody to their sides. */
export const tightCob: UpgradeDef = {
  name: 'Mazorca prieta',
  family: 'weapon',
  crop: Crop.Corn,
  crafted: 2,
  stats: { kernelDamage: 1.18, kernelSpread: 0.1, kernelLife: 4 / 3 },
};
