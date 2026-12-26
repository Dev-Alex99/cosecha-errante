import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';

export const awakenedCorn: AwakenedDef = {
  family: 'awakened',
  name: 'Maíz despierto',
  hp: 60,
  speed: 40,
  radius: 8,
  damage: 8,
  flies: false,
  crop: Crop.Corn,
};
