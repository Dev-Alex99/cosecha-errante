import { AWAKENED, BEAST, DT, HEART_RADIUS, LANTERNS, LANTERN_REACH, PLAYER, forTeam, sec } from '../../config.ts';
import { Ev, NO_OWNER, type Enemy } from '../../entities.ts';
import type { World } from '../../world.ts';
import type { EnemyState, ShotBirth } from '../defs.ts';
import { hypot, isWithin } from '../../hypot.ts';

// What several enemies do. What only one does is in its own file.

/** The states `bite`, `attackHeart` and `shootFrom` go through: whoever uses them declares these. */
export const COMMON = {
  walk: {},
  /** People see the blow coming. It lands on the last tick. */
  warn: { ticks: 12 },
  /** Right after the blow, whether it hit or not. It already walks: only its looks are different. */
  strike: { ticks: 9 },
} as const satisfies Record<string, EnemyState>;
export type Common = keyof typeof COMMON;

export function enter<State extends string>(e: Enemy<State>, state: NoInfer<State>): void {
  e.state = state;
  e.age = 0;
}

/** The blow is over: it walks again. */
export function recover<State extends string>(e: Enemy<State | Common>): void {
  if (e.state === 'strike' && e.age >= COMMON.strike.ticks) enter(e, 'walk');
}

/** A parasite does not see well next to a lantern that is alive. The awakened plants are used to them. */
function pace(w: World, e: Enemy): number {
  const { dazzle } = w.shell();
  if (dazzle === 0 || w.defOf(e).family !== 'parasite') return 1;
  return LANTERNS.some(({ x, y }) => isWithin(e.x - x, e.y - y, LANTERN_REACH)) ? 1 - dazzle : 1;
}

export function moveTo(w: World, e: Enemy, x: number, y: number): void {
  const dx = x - e.x,
    dy = y - e.y,
    d = hypot(dx, dy);
  if (d < 0.5) return;
  const v = (w.defOf(e).speed * pace(w, e) * DT) / d;
  e.x += dx * v;
  e.y += dy * v;
}

/** Goes there, warns and bites. True on the tick when the bite lands. */
export function bite<State extends string>(
  w: World,
  e: Enemy<State | Common>,
  x: number,
  y: number,
  reach: number,
): boolean {
  recover(e);
  const d = hypot(x - e.x, y - e.y);
  if (e.state === 'warn') {
    if (e.age < COMMON.warn.ticks) return false;
    enter(e, 'strike');
    e.cooldown = sec(0.8);
    return d < reach + 6;
  }
  if (d > reach) moveTo(w, e, x, y);
  else if (e.cooldown === 0) enter(e, 'warn');
  return false;
}

export function attackHeart<State extends string>(w: World, e: Enemy<State | Common>): void {
  const { radius, damage } = w.defOf(e);
  if (!bite(w, e, 0, 0, HEART_RADIUS + radius + 3)) return;
  biteHeart(w, damage);
}

function biteHeart(w: World, damage: number): void {
  const { bark } = w.shell();
  w.hurtBeast(damage * (1 - bark) * forTeam(BEAST.bittenByTeam[w.difficulty], w.activePlayers()));
  w.emit(Ev.HeartHurt, 0, 0, 0);
}

/** The states `goLoose` goes through: every awakened plant declares them. */
export const LOOSE = {
  /** On its way to the heart. */
  loose: {},
  /** It warns, and bites on the last tick. */
  gnaw: { ticks: COMMON.warn.ticks },
} as const satisfies Record<string, EnemyState>;
export type Loose = keyof typeof LOOSE;

/**
 * An awakened plant goes for whoever is close, and for the heart when nobody is: leaving it alone has a price. True
 * while it goes for the heart, and then it does nothing else. It ends the blow it has begun first.
 */
export function goLoose<State extends string>(w: World, e: Enemy<State | Loose | 'walk'>): boolean {
  if (e.state === 'gnaw') {
    if (e.age < LOOSE.gnaw.ticks) return true;
    enter(e, 'loose');
    e.cooldown = sec(0.8);
    biteHeart(w, AWAKENED.bite);
    return true;
  }
  const alone = w.nearestPlayer(e.x, e.y).d > AWAKENED.leash;
  if (alone && e.state === 'walk') enter(e, 'loose');
  if (!alone && e.state === 'loose') enter(e, 'walk');
  if (e.state !== 'loose') return false;
  if (hypot(e.x, e.y) > HEART_RADIUS + w.defOf(e).radius + 3) moveTo(w, e, 0, 0);
  else if (e.cooldown === 0) enter(e, 'gnaw');
  return true;
}

/** Keeps more or less that far from the nearest player, warns and fires. With nobody standing it goes for the heart. */
export function shootFrom<State extends string>(
  w: World,
  e: Enemy<State | Common>,
  distance: number,
  volley: (aim: number) => ShotBirth[],
): void {
  const { p, d } = w.nearestPlayer(e.x, e.y);
  if (!p) {
    attackHeart(w, e);
    return;
  }
  recover(e);
  const { x, y } = p.mover;
  if (e.state === 'warn') {
    if (e.age < COMMON.warn.ticks) return;
    for (const shot of volley(Math.atan2(y - e.y, x - e.x))) w.shoot(shot, NO_OWNER, e.x, e.y);
    enter(e, 'strike');
    e.cooldown = sec(2);
    return;
  }
  if (d > distance + 12) moveTo(w, e, x, y);
  else if (d < distance - 25) moveTo(w, e, 2 * e.x - x, 2 * e.y - y);
  if (d < distance + 40 && e.cooldown === 0) enter(e, 'warn');
}

/** Hurts whoever is that close. With `trample`, parasites too: people can use the awakened plants as a weapon. */
export function strikeAround(w: World, e: Enemy, reach: number, trample?: { radius: number; damage: number }): void {
  const { damage } = w.defOf(e);
  for (const p of w.players.values()) {
    if (hypot(p.mover.x - e.x, p.mover.y - e.y) < reach) w.hurtPlayer(p, damage);
  }
  if (!trample) return;
  for (const o of w.targets()) {
    const { family, radius } = w.defOf(o);
    if (o === e || family !== 'parasite') continue;
    const dx = o.x - e.x,
      dy = o.y - e.y;
    if (hypot(dx, dy) < trample.radius + radius) w.hurtEnemy(o, trample.damage, dx, dy, 120, NO_OWNER);
  }
}

/** From the centre of an enemy of that radius to that of a player it touches. */
export const touching = (radius: number, margin: number): number => radius + PLAYER.radius + margin;
