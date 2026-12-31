import { canBeHit, reaches, type EnemyView, type Snapshot } from '@ce/shared';
import type { Ghost } from './render/moment.ts';

/** The enemy that a shot of this player has just reached, if there is one. */
export function touched({ x, y, vx, struck }: Ghost, { enemies }: Snapshot): EnemyView | undefined {
  for (const e of enemies.values())
    if (e.id !== struck && canBeHit(e) && reaches(e.kind, e.x - x, e.y - y, vx)) return e;
  return undefined;
}
