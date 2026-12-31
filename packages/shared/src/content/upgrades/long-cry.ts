import type { UpgradeDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/** From five seconds of tears to seven. */
export const longCry: UpgradeDef = {
  name: 'Llanto largo',
  family: 'weapon',
  crop: Crop.Onion,
  stats: { tearTicks: 1.4 },
};
