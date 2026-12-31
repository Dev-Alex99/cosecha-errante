import type { Mind } from '../defs.ts';
import { awakenedCorn } from '../enemies/awakened-corn.ts';
import { Shot, type Awakened } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { goLoose, preyOf, shootFrom } from './moves.ts';

export const awakenedCornMind: Mind<StateOf<typeof Awakened.Corn>> = {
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
