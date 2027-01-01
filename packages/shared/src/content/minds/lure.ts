import { NO_OWNER, type Enemy, type Projectile } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import type { World } from '../../world.ts';
import { BRISTLES, DECOY, gnaw } from '../crops/turnip.ts';
import type { Common } from '../enemies/states.ts';
import { Shot } from '../ids.ts';
import { bite, enter } from './moves.ts';

// The turnip that somebody has stuck in the ground, for those that go after it. Awakened plants do not mind it.

type Point = Record<'x' | 'y', number>;

/** The nearest one that is closer than that, or null. */
export function lureOf(
  w: World,
  { x, y }: Point,
  reach: number = DECOY.reach,
  serves: (lure: Projectile) => boolean = () => true,
): Projectile | null {
  let best = null,
    least = reach;
  for (const s of w.projectiles) {
    if (s.kind !== Shot.Decoy || s.life <= 0) continue;
    const d = hypot(s.x - x, s.y - y);
    if (d < least && serves(s)) [best, least] = [s, d];
  }
  return best;
}

/**
 * The same, for a boss: it goes after them for a while, and then falls for none until it forgets. However many are thrown,
 * they do not hold it.
 */
export function temptOf(
  w: World,
  e: Enemy,
  ...how: [reach: number, serves?: (lure: Projectile) => boolean]
): Projectile | null {
  if (e.wary > 0 && e.wary <= DECOY.wary) return null;
  const lure = lureOf(w, e, ...how);
  if (lure && e.wary === 0) e.wary = DECOY.wary + DECOY.tempts;
  return lure;
}

/** A boss takes it whole, chokes and gets hurt, as much as a plant could hurt it. It falls for no other for a while. */
export function swallow<State extends string>(
  w: World,
  e: Enemy<State>,
  lure: Projectile,
  chokes: NoInfer<State>,
): void {
  lure.life = 0;
  e.wary = DECOY.wary;
  enter(e, chokes);
  w.hurtEnemy(e, BRISTLES.damage, 0, 0, 0, NO_OWNER);
}

/** Goes there and bites it, as if it were anything else, and it pricks. */
export function attackLure<State extends string>(w: World, e: Enemy<State | Common>, lure: Projectile): void {
  if (!bite(w, e, lure.x, lure.y, w.defOf(e).radius + DECOY.radius)) return;
  gnaw(lure);
  w.hurtEnemy(e, BRISTLES.damage, e.x - lure.x, e.y - lure.y, BRISTLES.knock, lure.owner);
}
