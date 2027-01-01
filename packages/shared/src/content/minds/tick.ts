import type { Mind } from '../defs.ts';
import { DISTRACTED, tick } from '../enemies/tick.ts';
import type { Parasite } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { attackLure, lureOf } from './lure.ts';
import { attackHeart, bite, touching } from './moves.ts';

export const tickMind: Mind<StateOf<typeof Parasite.Tick>> = {
  think(w, e) {
    const lure = lureOf(w, e);
    if (lure) return attackLure(w, e, lure);
    const { p, d } = w.nearestPlayer(e.x, e.y);
    if (!p || d >= DISTRACTED) attackHeart(w, e);
    else if (bite(w, e, p.mover.x, p.mover.y, touching(tick.radius, 4))) w.hurtPlayer(p, tick.damage);
  },
};
