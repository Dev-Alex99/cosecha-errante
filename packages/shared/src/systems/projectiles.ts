import { PEBBLE, PLAYER } from '../config.ts';
import { ENEMIES, SHOTS, canBeHit } from '../content/index.ts';
import { NO_OWNER, type Enemy, type Projectile } from '../entities.ts';
import { stepFlight } from '../movement.ts';
import type { World } from '../world.ts';
import { vulnerable } from './players.ts';
import { walk } from './walk.ts';

/**
 * A shot has just hurt that enemy, or tried to: whether it goes on. The client asks the same for those that it shows
 * without waiting. What bounces off an armour goes no further.
 */
export function goesOn(
  s: Pick<Projectile, 'damage' | 'hits' | 'struck'>,
  { id, kind }: Pick<Enemy, 'id' | 'kind'>,
): boolean {
  const def = ENEMIES[kind];
  const goes = s.hits > 1 && (def.family !== 'nest' || s.damage > def.armour);
  s.hits--;
  s.struck = id;
  return goes;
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
        if (Math.hypot(p.mover.x - s.x, p.mover.y - s.y) < PLAYER.radius + 3) {
          w.hurtPlayer(p, s.damage);
          return false;
        }
      }
    } else {
      for (const e of w.enemies) {
        if (e.id === s.struck) continue;
        // +3 de cortesía: el cliente ve a los enemigos con ~100 ms de retraso.
        if (Math.hypot(e.x - s.x, e.y - s.y) < ENEMIES[e.kind].radius + PEBBLE.radius + 3 && canBeHit(e)) {
          const left = s.struck === 0 ? 1 : (def.keeps ?? 1);
          w.hurtEnemy(e, s.damage * left, s.vx, s.vy, 70 * left, s.owner);
          return goesOn(s, e) && s.life > 0;
        }
      }
    }
    return s.life > 0;
  });
}
