import { ARENA_RX, LAST_NIGHT } from '../config.ts';
import { Ev } from '../entities.ts';
import type { World } from '../world.ts';
import { isNest } from './spawns.ts';

/**
 * The night has ended with the beast at the pass: the light comes in ahead of it, and whoever it reaches is no more. They
 * leave nothing behind, and nobody gets the credit. The clock says for how long the sun has been coming.
 */
export function stepSunrise(w: World): void {
  if (w.enemies.every(isNest)) return;
  w.clock++;
  const reach = ARENA_RX * (1 - (2 * (w.clock - LAST_NIGHT.sunrise.from)) / LAST_NIGHT.sunrise.lasts);
  const burns = w.enemies.filter((e) => !isNest(e) && e.x > reach);
  for (const e of burns) {
    e.hp = 0;
    w.emit(Ev.Kill, e.x, e.y, e.kind);
  }
  if (burns.length > 0) w.enemies = w.enemies.filter((e) => e.hp > 0);
}
