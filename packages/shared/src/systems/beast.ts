import { BEAST, DT } from '../config.ts';
import { CROPS, type CropKind } from '../content/index.ts';
import { Leg } from '../entities.ts';
import { hunger } from '../journey.ts';
import type { World } from '../world.ts';

/** Whether it is content with that much food. `was`: whether it was already. */
export const isContent = (food: number, was: boolean): boolean => food > (was ? BEAST.contentUntil : BEAST.content);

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
