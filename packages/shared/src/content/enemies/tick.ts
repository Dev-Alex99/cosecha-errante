import type { ParasiteDef } from '../defs.ts';

export const tick: ParasiteDef = {
  family: 'parasite',
  name: 'Garrapata',
  hp: 30,
  speed: 44,
  radius: 7,
  damage: 8,
  flies: false,
  cost: 1,
  arrives: { day: 1, over: 0 },
};
