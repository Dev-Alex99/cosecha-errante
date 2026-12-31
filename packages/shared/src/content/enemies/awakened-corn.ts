import type { AwakenedDef, ShotDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { COMMON, LOOSE, type Common, type Loose } from './states.ts';

export const enemyKernel: ShotDef = { predicted: false, hurtsBosses: true };

export const awakenedCorn: AwakenedDef<Common | Loose> = {
  family: 'awakened',
  name: 'Maíz despierto',
  states: { ...COMMON, ...LOOSE },
  hp: 60,
  speed: 40,
  radius: 8,
  damage: 8,
  flies: false,
  crop: Crop.Corn,
};
