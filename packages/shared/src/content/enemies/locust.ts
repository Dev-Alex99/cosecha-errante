import type { ParasiteDef } from '../defs.ts';

export const locust: ParasiteDef = {
  family: 'parasite',
  name: 'Langosta',
  hp: 20,
  speed: 70,
  radius: 6,
  damage: 6,
  flies: false,
  cost: 1.5,
  arrives: { day: 1, over: 0.5 },
};
