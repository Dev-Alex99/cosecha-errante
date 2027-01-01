import {
  AWAKENED,
  ENEMIES,
  Shot,
  Crop,
  Weeps,
  armourOf,
  isInSob,
  weepsOf,
  type CropKind,
  type Enemy,
  type Projectile,
  type World,
} from '../src/index.ts';
import { pierces } from '../src/content/minds/onion.ts';
import { burns, isCold, isEmber, isRed, isShut, lavaAt, opens, refugeOf } from './ember.ts';
import { clearOf, frostAt, isHidden, isHunger, spares } from './hunger.ts';
import { hypot } from '../src/hypot.ts';
import * as queen from './queen.ts';
import type { Policy } from './strategies.ts';

// What the bots know of a boss, whichever it is.

export const isBoss = (e: Enemy): boolean => ENEMIES[e.kind].family === 'boss';

/** Those worth a shot. Whoever fights a boss leaves alone the plants that go for it. */
export function toFight(w: World, noticed: readonly Enemy[], { hunts, quenches, melts }: Policy): readonly Enemy[] {
  const all = queen.toFight(w, noticed, hunts),
    boss = all.find((e) => isEmber(e) || isHunger(e));
  if (!boss) return all;
  if (!(isEmber(boss) ? quenches : melts)) return all.filter((e) => e !== boss);
  const canBeHurt = !ENEMIES[boss.kind].states[boss.state].untouchable;
  return all.filter(
    (e) => !(canBeHurt && w.defOf(e).family === 'awakened' && hypot(e.x - boss.x, e.y - boss.y) < AWAKENED.hunts),
  );
}
/** How much sooner than its distance says somebody is shot at. */
export const urgencyOf = (e: Enemy): number =>
  isRed(e) || queen.isOpen(e) ? 60 : isHunger(e) ? -130 : isBoss(e) ? -60 : 0;
/** Whether a stone does nothing to it. With its crust wet, it does. */
export const isDeaf = (e: Enemy): boolean => (isShut(e) && e.crying === 0) || isHidden(e);
/** Whether an onion would wet that crust. */
export const isDry = (e: Enemy): boolean => isShut(e) && e.crying === 0 && weepsOf(e) !== Weeps.Dry;
/** Whether a flame does to it more than its damage. */
export const fearsFire = (e: Enemy): boolean => isCold(e) || isHidden(e);
/** What wetting its crust is worth, in damage: all that it takes while it cries. */
const WET = 120;
/** What a blow of that crop gets besides its damage. */
export const savedFrom = (e: Enemy, crop: CropKind): number =>
  crop === Crop.Onion && isDry(e)
    ? WET
    : isEmber(e)
      ? opens(e, crop)
      : isHunger(e)
        ? spares(e, crop)
        : queen.savedFrom(e);
/** How wide it is for the pellets of the corn, which spread out on the way. */
export const widthOf = (e: Enemy): number => (isEmber(e) ? 60 : isHunger(e) ? 50 : queen.widthOf(e));
/** What a blow takes from that enemy. */
export const hurts = (e: Enemy, damage: number): number =>
  Math.max(0, pierces(damage, armourOf(ENEMIES[e.kind], e.state), e));
/** How far from an enemy is safe, when it is that far. */
export const berth = (e: Enemy, d: number): number =>
  isEmber(e) ? refugeOf(e, d) : isHunger(e) ? clearOf(e) : queen.berth(e);

/** The ground there burns, or something is about to come up or down on it. */
export const dangerAt = (w: World, at: { x: number; y: number }, margin = 0): Projectile | undefined =>
  lavaAt(w, at, margin) ?? frostAt(w, at) ?? w.projectiles.find((s) => s.kind === Shot.Sob && isInSob(s, at, margin));
export { burns };

/** The states in which an enemy is about to do something. */
export const WARNINGS: ReadonlySet<string> = new Set(['warn', 'brace', 'raise', 'eat']);
