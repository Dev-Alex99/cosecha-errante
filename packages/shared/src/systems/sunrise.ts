import { ARENA_RX, LAST_NIGHT } from '../config.ts';
import { Ev, Phase } from '../entities.ts';
import type { World } from '../world.ts';
import { isNest } from './spawns.ts';

/**
 * A last night has ended: the light comes in ahead of the beast, and whoever it reaches is no more. If the journey goes on,
 * they leave the same as if somebody had killed them. The clock says for how long the sun has been coming.
 */
export function stepSunrise(w: World): void {
  if (w.enemies.every(isNest)) return;
  // Nothing else moves it once the journey is over.
  if (w.phase === Phase.Won) w.clock++;
  const reach = ARENA_RX * (1 - (2 * (w.clock - LAST_NIGHT.sunrise.from)) / LAST_NIGHT.sunrise.lasts);
  const burns = w.enemies.filter((e) => !isNest(e) && e.x > reach);
  for (const e of burns) {
    if (w.phase === Phase.Playing) w.killEnemy(e);
    else {
      e.hp = 0;
      w.emit(Ev.Kill, e.x, e.y, e.kind);
    }
  }
  if (burns.length > 0) w.enemies = w.enemies.filter((e) => e.hp > 0);
}
