import { sec } from '../../config.ts';
import type { CropDef } from '../defs.ts';
import { Awakened } from '../ids.ts';

export const CORN_SHOT = { pellets: 6, spread: 0.42, damage: 11, speed: 380, life: 15 } as const;

export const corn: CropDef = {
  name: 'Maíz',
  weapon: 'Ráfaga',
  grow: sec(13),
  ripe: sec(14),
  restless: sec(6),
  yield: 3,
  food: 5,
  start: 6,
  looted: true,
  awakened: Awakened.Corn,
};
