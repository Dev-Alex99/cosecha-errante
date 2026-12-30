import type { AwakenedDef, ShotDef } from '../defs.ts';
import { Crop, Shot } from '../ids.ts';
import { COMMON, LOOSE, goLoose, preyOf, shootFrom, type Common, type Loose } from './moves.ts';

export const enemyKernel: ShotDef = { predicted: false, hurtsBosses: true };

export const awakenedCorn: AwakenedDef<Common | Loose> = {
  family: 'awakened',
  name: 'Maíz despierto',
  states: { ...COMMON, ...LOOSE },
  hp: 60,
  speed: 40,
  radius: 8,
  damage: 8,
  flies: false,
  crop: Crop.Corn,
  think(w, e) {
    const prey = preyOf(w, e);
    if (goLoose(w, e, prey)) return;
    shootFrom(w, e, prey, 90, (aim) =>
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
