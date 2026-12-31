import { sec } from '../../config.ts';
import type { ParasiteDef } from '../defs.ts';
import { COMMON, type Common } from './states.ts';

/** Ticks that a plant lasts in its mouth. */
export const EAT = sec(1.6);

export const locust: ParasiteDef<Common | 'eat'> = {
  family: 'parasite',
  name: 'Langosta',
  states: { ...COMMON, eat: { ticks: EAT } },
  hp: 20,
  speed: 70,
  radius: 6,
  damage: 6,
  flies: false,
  cost: 1.5,
  nights: [2, 1],
};
