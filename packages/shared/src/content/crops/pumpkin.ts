import { sec } from '../../config.ts';
import type { CropDef } from '../defs.ts';
import { Awakened } from '../ids.ts';

export const BOMB = { range: 170, radius: 48, damage: 70, flight: 16 } as const;

export const pumpkin: CropDef = {
  name: 'Calabaza',
  weapon: 'Bomba',
  grow: sec(24),
  ripe: sec(11),
  restless: sec(6),
  yield: 1,
  food: 17,
  start: 1,
  looted: false,
  awakened: Awakened.Pumpkin,
};
