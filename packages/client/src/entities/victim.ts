import type { EnemyView, PlayerView, Snapshot } from '@ce/shared';
import { ENEMY_CARDS } from './index.ts';

/** Whoever the blow it warns of is for: the enemies go for the nearest one who is standing. Null if it is not for a player. */
export function victimOf(e: EnemyView, state: string, { players }: Snapshot): PlayerView | null {
  const reach = ENEMY_CARDS[e.kind].threatens[state];
  if (reach === undefined) return null;
  let nearest: PlayerView | null = null,
    least = reach * reach;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (p.downed || p.absent) continue;
    // Squared: Math.hypot leaves a list to collect each time.
    const dx = p.x - e.x,
      dy = p.y - e.y,
      far = dx * dx + dy * dy;
    if (far >= least) continue;
    nearest = p;
    least = far;
  }
  return nearest;
}
