import type { Enemy } from '../../entities.ts';
import type { World } from '../../world.ts';
import { LAVA, isInLava, lie } from '../enemies/ember-lava.ts';
import { Shot } from '../ids.ts';
import { isGrown } from '../../farm.ts';
import { temptOf } from './lure.ts';
import { richest } from './moves.ts';

// Where the Rescoldo calls the lava. What it does once it is called is in enemies/ember-lava.ts.

export const callLava = (w: World, { x, y }: { x: number; y: number }): void => lie(w, Shot.Swell, x, y, LAVA.warns);

/**
 * Where the plants have the most to lose, and there is no lava nor there will be. A turnip stuck in the ground comes before
 * any of them, wherever it is, until it stops falling for them.
 */
export function besideLava(w: World, e: Enemy): ReturnType<typeof richest> {
  const isTaken = (at: { x: number; y: number }): boolean =>
    w.projectiles.some(({ kind, x, y }) => (kind === Shot.Swell || kind === Shot.Lava) && isInLava(at, x, y));
  return temptOf(w, e, Infinity, (lure) => !isTaken(lure)) ?? richest(w, e, isGrown, isTaken);
}
