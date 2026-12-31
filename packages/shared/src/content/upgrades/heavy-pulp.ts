import type { UpgradeDef } from '../defs.ts';
import { Crop } from '../ids.ts';

export const heavyPulp: UpgradeDef = {
  name: 'Pulpa pesada',
  family: 'weapon',
  crop: Crop.Pumpkin,
  stats: { bombRadius: 1.2 },
};
