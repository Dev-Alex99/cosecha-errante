import { BEAST, DAY_TICKS, DT, NIGHT_TICKS, TICK_RATE, forTeam } from '../config.ts';
import { CROPS, type CropKind } from '../content/index.ts';
import { Leg } from '../entities.ts';
import type { World } from '../world.ts';

/** Food per second. */
export const hunger = (players: number): number => forTeam(BEAST.foodPerSec, players);

/** Whether it is content with that much food. `was`: whether it was already. */
export const isContent = (food: number, was: boolean): boolean => food > (was ? BEAST.contentUntil : BEAST.content);

/** Ticks until the next night falls. `clock` is those since dawn or since nightfall. */
export const untilNightfall = (night: boolean, clock: number): number => (night ? NIGHT_TICKS : 0) + DAY_TICKS - clock;

/**
 * How far along the journey it will be after those ticks, if nobody gives it anything that makes it go faster but it does
 * not run out of food: its haste ends, and so does being well fed. The interface marks it on the bar of the journey.
 */
export function atNightfall(distance: number, food: number, haste: number, players: number, ticks: number): number {
  if (food <= 0) return distance;
  const hurries = Math.min(ticks, haste),
    trots = Math.min(ticks, (Math.max(0, food - BEAST.wellFed) / hunger(players)) * TICK_RATE);
  const hasty = BEAST.hasteSpeed - 1,
    fed = BEAST.wellFedSpeed - 1;
  // While both last, one multiplies the other.
  return distance + (ticks + hasty * hurries + fed * trots + hasty * fed * Math.min(hurries, trots)) * DT;
}

/** What a crop does to it besides feeding it. */
export function feel(w: World, crop: CropKind): void {
  const { haste = 0, heal = 0 } = CROPS[crop].effect ?? {};
  w.haste = Math.min(BEAST.hasteMax, w.haste + haste);
  w.beastHp = Math.min(BEAST.hp, w.beastHp + heal);
}

export function stepBeast(w: World): void {
  w.food = Math.max(0, w.food - hunger(w.activePlayers()) * DT);
  w.content = isContent(w.food, w.content);
  if (w.food === 0) w.hurtBeast(BEAST.starvingHpPerSec * DT);
  w.distance += w.walkSpeed() * DT;
  if (w.haste > 0) w.haste--;
  if (w.leg === Leg.Road && w.distance >= BEAST.journey) {
    w.leg = Leg.Pass;
    w.distance = BEAST.journey;
  }
}
