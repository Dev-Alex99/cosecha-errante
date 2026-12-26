import { PEBBLE, PLAYER } from '../config.ts';
import { ENEMIES, SHOTS, canBeHit } from '../content/index.ts';
import { NO_OWNER } from '../entities.ts';
import { stepFlight } from '../movement.ts';
import type { World } from '../world.ts';
import { vulnerable } from './players.ts';
import { walk } from './walk.ts';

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
        // +3 de cortesía: el cliente ve a los enemigos con ~100 ms de retraso.
        if (Math.hypot(e.x - s.x, e.y - s.y) < ENEMIES[e.kind].radius + PEBBLE.radius + 3 && canBeHit(e)) {
          w.hurtEnemy(e, s.damage, s.vx, s.vy, 70, s.owner);
          return false;
        }
      }
    }
    return s.life > 0;
  });
}
