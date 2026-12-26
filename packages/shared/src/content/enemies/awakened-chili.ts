import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';

export const awakenedChili: AwakenedDef = {
  family: 'awakened',
  name: 'Chile despierto',
  hp: 60,
  speed: 58,
  radius: 7,
  damage: 18,
  flies: false,
  crop: Crop.Chili,
};
