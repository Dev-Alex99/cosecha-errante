import { PEBBLE, PLAYER } from '../config.ts';
import { ENEMIES, SHOTS, canBeHit, type EnemyKind } from '../content/index.ts';
import { NO_OWNER, type Enemy, type Projectile } from '../entities.ts';
import { stepFlight } from '../movement.ts';
import type { World } from '../world.ts';
import { vulnerable } from './players.ts';
import { walk } from './walk.ts';
import { hypot, isWithin } from '../hypot.ts';

/**
 * How near the middle of an enemy a shot has to be to hit it. The client asks the same for those that it shows without
 * waiting: with another margin, they would hit somebody else than on the server.
 */
export const hitReach = (kind: EnemyKind): number =>
  // +3 de cortesía: el cliente ve a los enemigos con ~100 ms de retraso.
  ENEMIES[kind].radius + PEBBLE.radius + 3;

/**
 * A shot has just hurt that enemy, or tried to: whether it goes on. The client asks the same for those that it shows
 * without waiting. What bounces off an armour goes no further.
 */
export function goesOn(
  s: Pick<Projectile, 'damage' | 'hits' | 'struck'>,
  { id, kind }: Pick<Enemy, 'id' | 'kind'>,
): boolean {
  const def = ENEMIES[kind];
  const goes = s.hits > 1 && (!('armour' in def) || s.damage > def.armour);
  s.hits--;
  s.struck = id;
  return goes;
}

function hurtsBoss(w: World, s: Projectile): boolean {
  for (const e of w.enemies) {
    const def = ENEMIES[e.kind];
    if (def.family !== 'boss' || !canBeHit(e) || hypot(e.x - s.x, e.y - s.y) >= hitReach(e.kind)) continue;
    w.hurtEnemy(e, s.damage + def.armour, s.vx, s.vy, 0, NO_OWNER);
    return true;
  }
  return false;
}

export function stepProjectiles(w: World): void {
  w.projectiles = walk(w.projectiles, (s) => {
    stepFlight(s);
    const def = SHOTS[s.kind];
    if (def.land) {
      if (s.life > 0) return true;
      def.land(w, s);
      return false;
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
        if (isWithin(e.x - s.x, e.y - s.y, hitReach(e.kind)) && canBeHit(e)) {
          const left = s.struck === 0 ? 1 : (def.keeps ?? 1);
          w.hurtEnemy(e, s.damage * left, s.vx, s.vy, 70 * left, s.owner);
          return goesOn(s, e) && s.life > 0;
        }
      }
    }
    return s.life > 0;
  });
}
