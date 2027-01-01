import { DT, PLOTS, Stage } from '../../config.ts';
import type { Enemy, Projectile } from '../../entities.ts';
import type { World } from '../../world.ts';
import { TEARS, Weeps, isInTears, weepsOf } from '../crops/onion.ts';
import { Shot } from '../ids.ts';
import { lie } from './lie.ts';

/** What is left of the speed of a boss. */
export const bossPace = ({ crying, wept }: Pick<Enemy, 'crying' | 'wept'>): number =>
  crying === 0 ? 1 : TEARS.boss + (1 - TEARS.boss) * Math.min(1, wept / TEARS.tires);

/** What gets to somebody of a blow, with that armour. */
export const pierces = (damage: number, armour: number, { crying }: Pick<Enemy, 'crying'>): number =>
  crying === 0 ? damage - armour : damage * TEARS.exposes - Math.min(armour, TEARS.crust);

/** Only once in the same tick, however many clouds it is in. A boss also tires, and in the end does not notice them. */
function sting(w: World, e: Enemy, by: number): void {
  if (e.crying === 2 || weepsOf(e) === Weeps.Dry) return;
  if (w.defOf(e).family === 'boss' && ++e.wept > TEARS.tires) {
    e.wept = TEARS.tires + TEARS.dries;
    return;
  }
  e.crying = 2;
  e.lastHitBy = by;
  e.hp -= TEARS.stings * DT;
  if (e.hp <= 0) w.killEnemy(e);
}

/** One tick less of it. */
export function dry(e: Enemy, tick: number): void {
  if (e.wept > TEARS.tires) {
    e.wept--;
    // As new.
    if (e.wept === TEARS.tires) e.wept = 0;
  } else if (e.wept > 0 && tick % TEARS.forgets === 0) e.wept--;
}

/** It breaks, and leaves its tears there. */
export function breakOpen(w: World, s: Projectile): void {
  for (const e of w.targets()) {
    // A nest has no eyes.
    if (w.defOf(e).family === 'nest') continue;
    const dx = e.x - s.x,
      dy = e.y - s.y;
    if (isInTears(s, e, w.defOf(e).radius)) w.hurtEnemy(e, s.damage, dx, dy, 0, s.owner);
  }
  const isWater = w.statsOf(s.owner).tearWater > 1;
  lie(w, isWater ? Shot.WaterTears : Shot.Tears, s, s.leaves, 0, s);
}

export function makeWeep(w: World, s: Projectile): void {
  for (const e of w.targets()) {
    if (w.defOf(e).family !== 'nest' && isInTears(s, e)) sting(w, e, s.owner);
  }
}

/** And whoever plants under them has it watered. */
export function waterAndWeep(w: World, s: Projectile): void {
  makeWeep(w, s);
  for (const [i, { stage, frozen }] of w.plots.entries())
    if (stage === Stage.Dry && !frozen && isInTears(s, PLOTS[i])) w.water(i, s.owner);
}
