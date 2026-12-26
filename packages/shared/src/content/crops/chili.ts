import { sec } from '../../config.ts';
import type { CropDef } from '../defs.ts';
import { Awakened } from '../ids.ts';

export const CHILI_CONE = { range: 96, halfAngle: 0.5, damage: 26, burnTicks: sec(2), burnPerSec: 9 } as const;

export const chili: CropDef = {
  name: 'Chile',
  weapon: 'Llamarada',
  grow: sec(17),
  ripe: sec(12),
  restless: sec(6),
  yield: 2,
  food: 7,
  start: 3,
  looted: true,
  awakened: Awakened.Chili,
};
