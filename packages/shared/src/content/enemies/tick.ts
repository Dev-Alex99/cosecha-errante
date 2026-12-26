import type { ParasiteDef } from '../defs.ts';
import { COMMON, attackHeart, bite, touching, type Common } from './moves.ts';

/** It goes for the heart, but gets distracted by whoever comes this close. */
const DISTRACTED = 62;

export const tick: ParasiteDef<Common> = {
  family: 'parasite',
  name: 'Garrapata',
  states: COMMON,
  hp: 30,
  speed: 44,
  radius: 7,
  damage: 8,
  flies: false,
  cost: 1,
  arrives: { day: 1, over: 0 },
  think(w, e) {
    const { p, d } = w.nearestPlayer(e.x, e.y);
    if (!p || d >= DISTRACTED) attackHeart(w, e);
    else if (bite(w, e, p.mover.x, p.mover.y, touching(tick.radius, 4))) w.hurtPlayer(p, tick.damage);
  },
};
