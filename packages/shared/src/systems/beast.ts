import { BEAST, DT } from '../config.ts';
import { CROPS, type CropKind } from '../content/index.ts';
import { Leg } from '../entities.ts';
import { hunger } from '../journey.ts';
import type { World } from '../world.ts';

/** Whether it is content with that much food. `was`: whether it was already. */
export const isContent = (food: number, was: boolean): boolean => food > (was ? BEAST.contentUntil : BEAST.content);

/** What a crop does to it besides feeding it, times how seasoned it is. */
export function feel(w: World, crop: CropKind, spice: number): void {
  const { haste = 0, heal = 0 } = CROPS[crop].effect ?? {};
  w.haste = Math.min(BEAST.hasteMax, w.haste + haste * spice);
  const healed = Math.min(BEAST.hp, w.beastHp + heal * spice);
  w.chronicle().heals(healed - w.beastHp);
  w.beastHp = healed;
}

export function stepBeast(w: World): void {
  w.food = Math.max(0, w.food - hunger(w.activePlayers()) * DT);
  w.content = isContent(w.food, w.content);
  if (w.food === 0) w.hurtBeast(BEAST.starvingHpPerSec * DT, 'hunger');
  const speed = w.walkSpeed();
  w.distance += speed * DT;
  if (w.haste > 0 && speed > 0) w.chronicle().runs();
  if (w.haste > 0) w.haste--;
  if (w.leg === Leg.Road && w.distance >= BEAST.journey) {
    w.leg = Leg.Pass;
    w.distance = BEAST.journey;
  }
}
