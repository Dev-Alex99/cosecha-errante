import { Ev, type Projectile } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import type { World } from '../../world.ts';
import { BOMB } from '../crops/pumpkin.ts';
import { Shot } from '../ids.ts';
import { lie } from './lie.ts';

export function burst(w: World, s: Projectile): void {
  w.emit(Ev.Boom, s.x, s.y, Math.round(s.radius - BOMB.radius));
  for (const e of w.targets()) {
    const dx = e.x - s.x,
      dy = e.y - s.y;
    if (hypot(dx, dy) < s.radius + w.defOf(e).radius) w.hurtEnemy(e, s.damage, dx, dy, 220, s.owner);
  }
}

/** One with a wick does nothing where it falls until that burns out. */
export const lightWick = (w: World, s: Projectile): void => lie(w, Shot.Wick, s, s.leaves, s.damage, s);
