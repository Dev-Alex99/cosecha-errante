import { Shot, type EnemyView, type PlayerView, type ShotView, type Snapshot } from '@ce/shared';
import { ENEMY_CARDS } from './index.ts';

/** Where the way ends that it is about to run over in that state, or null. */
export function laneOf(e: EnemyView, state: string, { shots }: Snapshot): ShotView | null {
  if (ENEMY_CARDS[e.kind].lanes?.[state] === undefined) return null;
  for (const s of shots.values()) if (s.kind === Shot.Rush) return s;
  return null;
}

/** How far a point is from the way between two others, squared. */
function asideOf(p: PlayerView, from: EnemyView, to: ShotView): number {
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const along = ((p.x - from.x) * dx + (p.y - from.y) * dy) / (dx * dx + dy * dy || 1),
    part = Math.max(0, Math.min(1, along));
  return (from.x + dx * part - p.x) ** 2 + (from.y + dy * part - p.y) ** 2;
}

/** Whoever the blow it warns of is for: the enemies go for the nearest one who is standing. Null if it is not for a player. */
export function victimOf(e: EnemyView, state: string, now: Snapshot): PlayerView | null {
  const { players } = now,
    { threatens, lanes } = ENEMY_CARDS[e.kind],
    lane = laneOf(e, state, now),
    wide = lane && lanes?.[state],
    reach = wide ? Infinity : threatens[state];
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
    if (far >= least || (lane && wide && asideOf(p, e, lane) > wide * wide)) continue;
    nearest = p;
    least = far;
  }
  return nearest;
}
