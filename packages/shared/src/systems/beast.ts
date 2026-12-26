import { BEAST, DT } from '../config.ts';
import { Phase } from '../entities.ts';
import type { World } from '../world.ts';

export function stepBeast(w: World): void {
  w.food = Math.max(0, w.food - BEAST.foodPerSec * DT);
  if (w.food === 0) w.hurtBeast(BEAST.starvingHpPerSec * DT);
  w.distance += w.walkSpeed() * DT;
  if (w.distance >= BEAST.journey && w.phase === Phase.Playing) w.phase = Phase.Won;
}
