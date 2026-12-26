import type { ParasiteDef, ShotDef } from '../defs.ts';
import { Shot } from '../ids.ts';
import { COMMON, shootFrom, type Common } from './moves.ts';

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
  arrives: { day: 2, over: 0.75 },
  think(w, e) {
    shootFrom(w, e, 105, (angle) => [{ kind: Shot.Spit, angle, speed: 125, life: 60, damage: wasp.damage }]);
  },
};
