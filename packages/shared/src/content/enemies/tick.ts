import type { ParasiteDef } from '../defs.ts';
import { COMMON, type Common } from './states.ts';

/** It goes for the heart, but gets distracted by whoever comes this close. */
export const DISTRACTED = 62;

export const tick: ParasiteDef<Common> = {
  family: 'parasite',
  name: 'Garrapata',
  states: COMMON,
  hp: 30,
  speed: 44,
  radius: 7,
  damage: 8,
  flies: false,
  cost: 1,
  nights: [2],
};
