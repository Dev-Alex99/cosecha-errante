import type { UpgradeDef } from '../defs.ts';
import { Crop } from '../ids.ts';

/**
 * The grains in the middle of each handful (`core`, in `CORN_SHOT`) go through the first one they hit, and hurt one more.
 * They bounce off a nest all the same.
 */
export const hardGrain: UpgradeDef = {
  name: 'Grano duro',
  family: 'weapon',
  crop: Crop.Corn,
  stats: { kernelHits: 2 },
};
