import { AWAKENED, ENEMIES, armourOf, type CropKind, type Enemy, type World } from '../src/index.ts';
import { distance } from './ground.ts';
import { isEmber, isRed, isShut, opens, refugeOf } from './ember.ts';
import * as queen from './queen.ts';
import type { Policy } from './strategies.ts';

// What the bots know of a boss, whichever it is.

export const isBoss = (e: Enemy): boolean => ENEMIES[e.kind].family === 'boss';

/** Those worth a shot. Whoever fights a boss leaves alone the plants that go for it. */
export function toFight(w: World, noticed: readonly Enemy[], { hunts, quenches }: Policy): readonly Enemy[] {
  const all = queen.toFight(w, noticed, hunts),
    ember = all.find(isEmber);
  if (!ember) return all;
  if (!quenches) return all.filter((e) => e !== ember);
  const canBeHurt = !ENEMIES[ember.kind].states[ember.state].untouchable;
  return all.filter((e) => !(canBeHurt && w.defOf(e).family === 'awakened' && distance(e, ember) < AWAKENED.hunts));
}
/** How much sooner than its distance says somebody is shot at. */
export const urgencyOf = (e: Enemy): number => (isRed(e) ? 60 : isBoss(e) ? -60 : 0);
/** Whether a stone does nothing to it. */
export const isDeaf = isShut;
/** What a blow of that crop gets besides its damage. */
export const savedFrom = (e: Enemy, crop: CropKind): number => (isEmber(e) ? opens(e, crop) : queen.savedFrom(e));
/** How wide it is for the pellets of the corn, which spread out on the way. */
export const widthOf = (e: Enemy): number => (isEmber(e) ? 60 : queen.widthOf(e));
/** What a blow takes from that enemy. */
export const hurts = (e: Enemy, damage: number): number =>
  isEmber(e) ? Math.max(0, damage - armourOf(ENEMIES[e.kind], e.state)) : queen.hurts(e, damage);
/** How far from an enemy is safe, when it is that far. */
export const berth = (e: Enemy, d: number): number => (isEmber(e) ? refugeOf(e, d) : queen.berth(e));
