import type { ParasiteDef, ShotDef } from '../defs.ts';
import { COMMON, type Common } from './states.ts';

export const spit: ShotDef = { predicted: false };

export const wasp: ParasiteDef<Common> = {
  family: 'parasite',
  name: 'Avispa',
  states: COMMON,
  hp: 20,
  speed: 62,
  radius: 6,
  damage: 9,
  flies: true,
  cost: 2,
  nights: [0, 1],
};
