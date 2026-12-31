import type { UpgradeDef } from '../defs.ts';
import { Crop, Upgrade } from '../ids.ts';

/**
 * The flame hits half as hard, but whoever it reaches burns for eight seconds, and not two, and sets on fire whoever
 * touches them (`spread`, in systems/enemies.ts): one unit does more, and later. Fired at the same one again, it only
 * starts over. A nest burns as it always has.
 */
export const slowFire: UpgradeDef = {
  name: 'Fuego lento',
  family: 'weapon',
  crop: Crop.Chili,
  crafted: 1,
  against: Upgrade.LongEmber,
  stats: { flameDamage: 0.5, burnTicks: 4 },
};
