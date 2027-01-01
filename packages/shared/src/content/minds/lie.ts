import { NO_OWNER } from '../../entities.ts';
import type { World } from '../../world.ts';
import type { ShotKind } from '../ids.ts';

/** A shot that does not fly: it waits there until its life ends. */
export function lie(
  w: World,
  kind: ShotKind,
  { x, y }: { x: number; y: number },
  life: number,
  damage = 0,
  owner = NO_OWNER,
): void {
  w.launch({ kind, owner, x, y, vx: 0, vy: 0, life, damage, hits: 1 });
}
