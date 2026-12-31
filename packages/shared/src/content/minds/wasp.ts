import type { Mind } from '../defs.ts';
import { wasp } from '../enemies/wasp.ts';
import { Shot, type Parasite } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { nearestOf, shootFrom } from './moves.ts';

export const waspMind: Mind<StateOf<typeof Parasite.Wasp>> = {
  think(w, e) {
    shootFrom(w, e, nearestOf(w, e), 105, (angle) => [
      { kind: Shot.Spit, angle, speed: 125, life: 60, damage: wasp.damage },
    ]);
  },
};
