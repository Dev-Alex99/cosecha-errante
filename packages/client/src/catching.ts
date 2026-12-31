import { ENEMIES, SLOW_FIRE, type EnemyView, type Snapshot } from '@ce/shared';
import type { Change } from './changes.ts';
import { aimByte } from './entities/aim.ts';
import { LEAPS } from './entities/ember.ts';

/** What two enemies may have moved apart since one set the other on fire. */
const ROOM = 8;

/** Slow fire that goes from one who already burnt to another next to them. */
export function catches(a: Snapshot, b: Snapshot): Change[] {
  const all: Change[] = [];
  for (const e of b.enemies.values()) {
    if (!e.embers || a.enemies.get(e.id)?.burning !== false) continue;
    let from: EnemyView | null = null,
      least = ENEMIES[e.kind].radius + SLOW_FIRE.reach + ROOM;
    for (const o of a.enemies.values()) {
      const gap = Math.hypot(o.x - e.x, o.y - e.y) - ENEMIES[o.kind].radius;
      if (o.id === e.id || !o.embers || gap >= least) continue;
      from = o;
      least = gap;
    }
    if (!from) continue;
    const angle = aimByte(Math.atan2(e.y - from.y, e.x - from.x));
    all.push({ act: LEAPS, x: (e.x + from.x) / 2, y: (e.y + from.y) / 2, a: angle });
  }
  return all;
}
