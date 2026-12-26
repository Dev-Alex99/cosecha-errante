import { DT, HEART_RADIUS, PLAYER, sec } from '../../config.ts';
import { Ev, NO_OWNER, type Enemy } from '../../entities.ts';
import type { World } from '../../world.ts';
import type { ShotBirth } from '../defs.ts';

// What several enemies do. What only one does is in its own file.

export function moveTo(w: World, e: Enemy, x: number, y: number): void {
  const dx = x - e.x,
    dy = y - e.y,
    d = Math.hypot(dx, dy);
  if (d < 0.5) return;
  const v = (w.defOf(e).speed * DT) / d;
  e.x += dx * v;
  e.y += dy * v;
}

/** Goes there, warns and bites. True on the tick when the bite lands. */
export function bite(w: World, e: Enemy, x: number, y: number, reach: number): boolean {
  const d = Math.hypot(x - e.x, y - e.y);
  if (e.windup > 0) {
    if (--e.windup > 0) return false;
    e.cooldown = sec(0.8);
    return d < reach + 6;
  }
  if (d > reach) moveTo(w, e, x, y);
  else if (e.cooldown === 0) e.windup = 12;
  return false;
}

/**
 * It warns with `windup`, like any bite. An enemy that uses `windup` for a blow of its own must not take this one for
 * it: it would never reach the heart.
 */
export function attackHeart(w: World, e: Enemy): void {
  const { radius, damage } = w.defOf(e);
  if (!bite(w, e, 0, 0, HEART_RADIUS + radius + 3)) return;
  w.hurtBeast(damage);
  w.emit(Ev.HeartHurt, 0, 0, 0);
}

/** Keeps more or less that far from the nearest player, warns and fires. With nobody standing it goes for the heart. */
export function shootFrom(w: World, e: Enemy, distance: number, volley: (aim: number) => ShotBirth[]): void {
  const { p, d } = w.nearestPlayer(e.x, e.y);
  if (!p) {
    attackHeart(w, e);
    return;
  }
  const { x, y } = p.mover;
  if (e.windup > 0) {
    if (--e.windup > 0) return;
    for (const shot of volley(Math.atan2(y - e.y, x - e.x))) w.shoot(shot, NO_OWNER, e.x, e.y);
    e.cooldown = sec(2);
    return;
  }
  if (d > distance + 12) moveTo(w, e, x, y);
  else if (d < distance - 25) moveTo(w, e, 2 * e.x - x, 2 * e.y - y);
  if (d < distance + 40 && e.cooldown === 0) e.windup = 12;
}

/** Hurts whoever is that close, and tramples the parasites: people can use the awakened plants as a weapon. */
export function strikeAround(w: World, e: Enemy, reach: number, trample: { radius: number; damage: number }): void {
  const { damage } = w.defOf(e);
  for (const p of w.players.values()) {
    if (Math.hypot(p.mover.x - e.x, p.mover.y - e.y) < reach) w.hurtPlayer(p, damage);
  }
  for (const o of w.enemies) {
    const { family, radius } = w.defOf(o);
    if (o === e || family !== 'parasite' || o.hp <= 0) continue;
    const dx = o.x - e.x,
      dy = o.y - e.y;
    if (Math.hypot(dx, dy) < trample.radius + radius) w.hurtEnemy(o, trample.damage, dx, dy, 120, NO_OWNER);
  }
}

/** From the centre of an enemy of that radius to that of a player it touches. */
export const touching = (radius: number, margin: number): number => radius + PLAYER.radius + margin;
