import type { ParasiteDef, ShotDef } from '../defs.ts';

export const spit: ShotDef = { predicted: false };

export const wasp: ParasiteDef = {
  family: 'parasite',
  name: 'Avispa',
  hp: 20,
  speed: 62,
  radius: 6,
  damage: 9,
  flies: true,
  cost: 2,
  arrives: { day: 2, over: 0.75 },
};
