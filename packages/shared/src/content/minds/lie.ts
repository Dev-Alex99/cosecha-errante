import { NO_OWNER, type Projectile } from '../../entities.ts';
import type { World } from '../../world.ts';
import type { ShotKind } from '../ids.ts';

/** A shot that does not fly: it waits there until its life ends. If it comes out of another, it is of the same player. */
export function lie(
  w: World,
  kind: ShotKind,
  { x, y }: { x: number; y: number },
  life: number,
  damage = 0,
  from?: Projectile,
): void {
  const { owner = NO_OWNER, radius } = from ?? {};
  w.launch({ kind, owner, x, y, vx: 0, vy: 0, life, damage, hits: 1, radius: radius ?? 0 });
}
