import { AWAKENED, ENEMIES, type EnemyView, type PlayerView, type Snapshot } from '@ce/shared';

/**
 * Whoever something that has woken up follows before anybody else: the nearest of those with a longer leash than usual, or
 * null. The simulation decides it: see `preyOf` (content/minds/moves.ts). `leashes`: by seat, from how far it goes for each
 * one.
 */
export function herderOf(e: EnemyView, { players, enemies }: Snapshot, leashes: readonly number[]): PlayerView | null {
  if (ENEMIES[e.kind].family !== 'awakened') return null;
  let nearest: PlayerView | null = null,
    least = Infinity;
  for (let i = 0; i < players.length; i++) {
    const p = players[i],
      leash = leashes[p.id] ?? 0,
      far = (p.x - e.x) ** 2 + (p.y - e.y) ** 2;
    if (leash <= AWAKENED.leash || p.downed || p.absent || far > leash * leash || far >= least) continue;
    nearest = p;
    least = far;
  }
  // A boss comes before any player, unless nothing touches it now.
  if (nearest)
    for (const o of enemies.values())
      if (
        ENEMIES[o.kind].family === 'boss' &&
        !ENEMIES[o.kind].states[o.state].untouchable &&
        (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < AWAKENED.hunts ** 2
      )
        return null;
  return nearest;
}
