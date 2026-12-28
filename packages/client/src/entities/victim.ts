import type { EnemyView, PlayerView, Snapshot } from '@ce/shared';
import { ENEMY_CARDS } from './index.ts';

/** Whoever the blow it warns of is for: the enemies go for the nearest one who is standing. Null if it is not for a player. */
export function victimOf(e: EnemyView, state: string, { players }: Snapshot): PlayerView | null {
  let nearest: PlayerView | null = null,
    distance = ENEMY_CARDS[e.kind].threatens[state] ?? 0;
  for (const p of players) {
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (p.downed || p.absent || d >= distance) continue;
    nearest = p;
    distance = d;
  }
  return nearest;
}
