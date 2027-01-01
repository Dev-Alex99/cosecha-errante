import type { Enemy } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import type { World } from '../../world.ts';
import type { Mind } from '../defs.ts';
import { wasp } from '../enemies/wasp.ts';
import { Shot, type Parasite } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { lureOf } from './lure.ts';
import { nearestOf, shootFrom, type Prey } from './moves.ts';

/** It spits at the turnip instead, from as far. */
function preyOf(w: World, e: Enemy): Prey | null {
  const lure = lureOf(w, e);
  return lure ? { x: lure.x, y: lure.y, d: hypot(lure.x - e.x, lure.y - e.y) } : nearestOf(w, e);
}

export const waspMind: Mind<StateOf<typeof Parasite.Wasp>> = {
  think(w, e) {
    shootFrom(w, e, preyOf(w, e), 105, (angle) => [
      { kind: Shot.Spit, angle, speed: 125, life: 60, damage: wasp.damage },
    ]);
  },
};
