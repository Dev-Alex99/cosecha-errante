import { PLAYER } from '../config.ts';
import { ENEMIES, SHOTS, canBeHit } from '../content/index.ts';
import { LANDINGS, STAYS } from '../content/minds/index.ts';
import { NO_OWNER, type Projectile } from '../entities.ts';
import { goesOn, reaches } from '../flight.ts';
import { isWithin } from '../hypot.ts';
import { stepFlight } from '../movement.ts';
import { vulnerable } from './players.ts';
import { walk } from './walk.ts';
import type { World } from '../world.ts';

function hurtsBoss(w: World, s: Projectile): boolean {
  for (const e of w.enemies) {
    const def = ENEMIES[e.kind];
    if (def.family !== 'boss' || !canBeHit(e) || !reaches(e.kind, e.x - s.x, e.y - s.y, s.vx)) continue;
    w.trample(e, s.damage, s.vx, s.vy, 0);
    return true;
  }
  return false;
}

export function stepProjectiles(w: World): void {
  const all = w.projectiles;
  const left = walk(all, (s) => {
    stepFlight(s);
    const def = SHOTS[s.kind];
    if (def.lands) {
      if (s.life > 0) return true;
      LANDINGS[s.kind]!(w, s);
      return false;
    }
    if (def.stays) {
      STAYS[s.kind]!(w, s);
      return s.life > 0;
    }
    if (s.owner === NO_OWNER) {
      for (const p of w.players.values()) {
        if (!vulnerable(p)) continue;
        if (isWithin(p.mover.x - s.x, p.mover.y - s.y, PLAYER.radius + 3)) {
          w.hurtPlayer(p, s.damage);
          return false;
        }
      }
      if (def.hurtsBosses && hurtsBoss(w, s)) return false;
    } else {
      for (const e of w.enemies) {
        if (e.id === s.struck) continue;
        if (reaches(e.kind, e.x - s.x, e.y - s.y, s.vx) && canBeHit(e)) {
          const left = s.struck === 0 ? 1 : (def.keeps ?? 1);
          w.hurtEnemy(e, s.damage * left, s.vx, s.vy, 70 * left, s.owner);
          return goesOn(s, e) && s.life > 0;
        }
      }
    }
    return s.life > 0;
  });
  // A blow may have taken some away meanwhile, and then the list is another one: of those that were here, only what is in both.
  w.projectiles = w.projectiles === all ? left : w.projectiles.filter((s) => left.includes(s) || !all.includes(s));
}
