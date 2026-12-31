import { PEBBLE } from './config.ts';
import { heightTo } from './content/defs.ts';
import { ENEMIES, armourOf, type EnemyKind } from './content/index.ts';
import type { Enemy, Projectile } from './entities.ts';
import { isWithin } from './hypot.ts';

// Whom a shot hits, asked on the server and in the client.

/**
 * How near the middle of an enemy a shot has to be to hit it. The client asks the same for those that it shows without
 * waiting: with another margin, they would hit somebody else than on the server.
 */
export const hitReach = (kind: EnemyKind): number =>
  // +3 de cortesía: el cliente ve a los enemigos con ~100 ms de retraso.
  ENEMIES[kind].radius + PEBBLE.radius + 3;

/**
 * Whether a shot with that speed hits an enemy whose middle is that far from it. The body of somebody tall only stops
 * those that go towards it from a side: whoever is behind can still shoot at what they see there.
 */
export function reaches(kind: EnemyKind, dx: number, dy: number, vx: number): boolean {
  const reach = hitReach(kind);
  if (isWithin(dx, dy, reach)) return true;
  return dx * vx > 0 && isWithin(dx, heightTo(ENEMIES[kind], dy), reach);
}

/**
 * A shot has just hurt that enemy, or tried to: whether it goes on. The client asks the same for those that it shows
 * without waiting. What bounces off an armour goes no further.
 */
export function goesOn(
  s: Pick<Projectile, 'damage' | 'hits' | 'struck'>,
  { id, kind, state }: Pick<Enemy, 'id' | 'kind' | 'state'>,
): boolean {
  const armour = armourOf(ENEMIES[kind], state);
  const goes = s.hits > 1 && (armour === 0 || s.damage > armour);
  s.hits--;
  s.struck = id;
  return goes;
}
