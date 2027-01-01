import { LANTERNS, PLOTS, Stage, sec } from '../../config.ts';
import { NO_OWNER, type Enemy, type Projectile } from '../../entities.ts';
import { isWithin } from '../../hypot.ts';
import { angleDiff } from '../../movement.ts';
import type { World } from '../../world.ts';
import { FROST, isInFrost } from '../enemies/hunger-ice.ts';
import { Shot } from '../ids.ts';
import { isItsNight } from './ember-lava.ts';
import { richest } from './moves.ts';

// Where the White Hunger calls the frost, what it does to the beds and to the store, and what a flame melts of it. All of it
// goes away with her.

/** Of the store. */
export const LARDER = {
  /** Of what can be used, the part that each breath takes, and the units that it never touches. */
  part: 0.5,
  leaves: 3,
  /** Units that the warmth of the beast lets out with each one that it eats, and ticks until one melts by itself. */
  warms: 2,
  melts: sec(7),
} as const;

export function callFrost(w: World, { x, y }: { x: number; y: number }): void {
  const { warns: life, damage } = FROST;
  w.launch({ kind: Shot.Frost, owner: NO_OWNER, x, y, vx: 0, vy: 0, life, damage, hits: 1 });
}
export function freeze(w: World, { x, y, damage }: Projectile): void {
  if (!isItsNight(w)) return;
  for (let i = 0; i < w.plots.length; i++) if (isInFrost(PLOTS[i], x, y)) w.plots[i].frozen = true;
  for (const p of w.players.values()) if (isInFrost(p.mover, x, y)) w.hurtPlayer(p, damage);
}
/** A flame from there melts the ice of what is ahead, and lights the lanterns that she has put out. */
export function warm(w: World, x: number, y: number, aim: number, reach: number, halfAngle: number): void {
  const isWarm = (at: { x: number; y: number }): boolean =>
    isWithin(at.x - x, at.y - y, reach) &&
    (isWithin(at.x - x, at.y - y, 14) || Math.abs(angleDiff(Math.atan2(at.y - y, at.x - x), aim)) < halfAngle);
  for (let i = 0; i < w.plots.length; i++) if (w.plots[i].frozen && isWarm(PLOTS[i])) w.plots[i].frozen = false;
  if (w.dimmed.some((i) => isWarm(LANTERNS[i]))) w.dimmed = w.dimmed.filter((i) => !isWarm(LANTERNS[i]));
}
/** Somebody has cut her breath short: what was on its way does not come. */
export function callOff(w: World): void {
  w.projectiles = w.projectiles.filter(({ kind }) => kind !== Shot.Frost);
}

/** Where there is the most to freeze, and no frost is on its way. */
export const lushest = (w: World, from: { x: number; y: number }): ReturnType<typeof richest> =>
  richest(
    w,
    from,
    ({ stage }) => stage >= Stage.Ripe,
    (at) => w.projectiles.some(({ kind, x, y }) => kind === Shot.Frost && isInFrost(at, x, y)),
  );

/** She blows on what is that close. */
export function freezeAround(w: World, { x, y }: Enemy, reach: number): void {
  for (let i = 0; i < w.plots.length; i++)
    if (isWithin(PLOTS[i].x - x, PLOTS[i].y - y, reach)) w.plots[i].frozen = true;
}

/** Units of all the crops together. */
export const unitsOf = (stock: readonly number[]): number => stock.reduce((sum, n) => sum + n, 0);

/** Always from what there is the most of, so that something of each crop is left. The first one of those alike. */
function move(from: number[], to: number[], units: number): void {
  for (let left = units; left > 0; left--) {
    const most = Math.max(...from);
    if (most <= 0) return;
    const crop = from.indexOf(most);
    from[crop]--;
    to[crop]++;
  }
}

export function freezeStore(w: World): void {
  const units = unitsOf(w.stock);
  move(w.stock, w.iced, Math.min(Math.ceil(units * LARDER.part), units - LARDER.leaves));
}
/** That many units can be used again. */
export const thawStore = (w: World, units: number): void => move(w.iced, w.stock, units);

/** Nothing of hers is left. */
export function thawAll(w: World): void {
  callOff(w);
  thawStore(w, Infinity);
  w.dimmed = [];
  for (const plot of w.plots) plot.frozen = false;
}
