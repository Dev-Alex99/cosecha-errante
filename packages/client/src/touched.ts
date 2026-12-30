import { canBeHit, hitReach, type EnemyView, type Snapshot } from '@ce/shared';
import type { Ghost } from './render/moment.ts';

/** The enemy that a shot of this player has just reached, if there is one. */
export function touched({ x, y, struck }: Ghost, { enemies }: Snapshot): EnemyView | undefined {
  for (const e of enemies.values())
    if (e.id !== struck && canBeHit(e) && Math.hypot(e.x - x, e.y - y) < hitReach(e.kind)) return e;
  return undefined;
}
