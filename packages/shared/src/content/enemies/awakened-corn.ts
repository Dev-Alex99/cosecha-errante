import type { AwakenedDef, ShotDef } from '../defs.ts';
import { Crop, Shot } from '../ids.ts';
import { COMMON, shootFrom, type Common } from './moves.ts';

export const enemyKernel: ShotDef = { predicted: false };

export const awakenedCorn: AwakenedDef<Common> = {
  family: 'awakened',
  name: 'Maíz despierto',
  states: COMMON,
  hp: 60,
  speed: 40,
  radius: 8,
  damage: 8,
  flies: false,
  crop: Crop.Corn,
  think(w, e) {
    shootFrom(w, e, 90, (aim) =>
      [-0.22, 0, 0.22].map((side) => ({
        kind: Shot.EnemyKernel,
        angle: aim + side,
        speed: 150,
        life: 45,
        damage: awakenedCorn.damage,
      })),
    );
  },
};
