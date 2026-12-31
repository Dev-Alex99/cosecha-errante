import { Ev, type Projectile } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import type { World } from '../../world.ts';
import { BOMB } from '../crops/pumpkin.ts';
import { Shot } from '../ids.ts';

export function burst(w: World, s: Projectile): void {
  const { bombRadius } = w.statsOf(s.owner);
  w.emit(Ev.Boom, s.x, s.y, Math.round(bombRadius - BOMB.radius));
  for (const e of w.targets()) {
    const dx = e.x - s.x,
      dy = e.y - s.y;
    if (hypot(dx, dy) < bombRadius + w.defOf(e).radius) w.hurtEnemy(e, s.damage, dx, dy, 220, s.owner);
  }
}

/** One with a wick does nothing where it falls until that burns out. */
export function lightWick(w: World, { owner, x, y, damage }: Projectile): void {
  w.launch({ kind: Shot.Wick, owner, x, y, vx: 0, vy: 0, life: w.statsOf(owner).wick, damage, hits: 1 });
}
