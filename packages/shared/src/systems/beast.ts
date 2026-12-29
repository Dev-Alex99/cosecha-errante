import { BEAST, DAY_TICKS, DT, NIGHT_TICKS, forTeam } from '../config.ts';
import { CROPS, type CropKind } from '../content/index.ts';
import { Phase } from '../entities.ts';
import type { World } from '../world.ts';

/** Food per second. */
export const hunger = (players: number): number => forTeam(BEAST.foodPerSec, players);

/**
 * How far along the journey it will be when the next night falls, if it keeps that pace. The interface marks it on the bar
 * of the journey. `clock` is the ticks since dawn or since nightfall.
 */
export const atNightfall = (distance: number, pace: number, night: boolean, clock: number): number =>
  distance + pace * ((night ? NIGHT_TICKS : 0) + DAY_TICKS - clock) * DT;

/** What a crop does to it besides feeding it. */
export function feel(w: World, crop: CropKind): void {
  const { haste = 0, heal = 0 } = CROPS[crop].effect ?? {};
  w.haste = Math.min(BEAST.hasteMax, w.haste + haste);
  w.beastHp = Math.min(BEAST.hp, w.beastHp + heal);
}

export function stepBeast(w: World): void {
  w.food = Math.max(0, w.food - hunger(w.activePlayers()) * DT);
  if (w.food === 0) w.hurtBeast(BEAST.starvingHpPerSec * DT);
  w.distance += w.walkSpeed() * DT;
  if (w.haste > 0) w.haste--;
  if (w.distance >= BEAST.journey && w.phase === Phase.Playing) w.phase = Phase.Won;
}
