import type { AwakenedDef, ShotDef } from '../defs.ts';
import { Crop } from '../ids.ts';

export const enemyKernel: ShotDef = { predicted: false };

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
