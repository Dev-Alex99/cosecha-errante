import { CROPS, DT, ENEMIES, PEBBLE, canBeHit, hitReach, type CropKind, type Snapshot } from '@ce/shared';
import type { Weapon } from './fingers.ts';

interface Place {
  readonly x: number;
  readonly y: number;
}
const SLING = PEBBLE.speed * PEBBLE.life * DT;

/**
 * The enemy that a touch goes for: the nearest of those that the weapon reaches. A nest is not going anywhere, and only
 * counts with nobody else there.
 */
export function nearest(
  { enemies }: Pick<Snapshot, 'enemies'>,
  weapon: Weapon,
  crop: CropKind,
  from: Place,
): Place | null {
  const range = weapon === 'fire' ? SLING : CROPS[crop].reach.range;
  let found: Place | null = null,
    least = Infinity;
  for (const e of enemies.values()) {
    const away = Math.hypot(e.x - from.x, e.y - from.y) - hitReach(e.kind);
    if (away > range || !canBeHit(e)) continue;
    const far = ENEMIES[e.kind].family === 'nest' ? away + range * 2 : away;
    if (far >= least) continue;
    least = far;
    found = e;
  }
  return found;
}
