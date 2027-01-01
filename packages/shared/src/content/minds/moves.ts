import {
  AWAKENED,
  BEAST,
  BED_PLOTS,
  DT,
  HEART_RADIUS,
  LANTERNS,
  LANTERN_REACH,
  PLAYER,
  PLOTS,
  Stage,
  forTeam,
  sec,
} from '../../config.ts';
import { Ev, NO_OWNER, type Enemy, type Plot } from '../../entities.ts';
import type { World } from '../../world.ts';
import { TEARS } from '../crops/onion.ts';
import type { ShotBirth } from '../defs.ts';
import { COMMON, LOOSE, type Common, type Loose } from '../enemies/states.ts';
import { hypot, isWithin } from '../../hypot.ts';
import { bossPace } from './onion.ts';

type Point = Record<'x' | 'y', number>;

// What several enemies do. What only one does is in its own file.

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
  const { family } = w.defOf(e),
    { dazzle } = w.shell(),
    sees = family === 'boss' ? bossPace(e) : e.crying === 0 ? 1 : TEARS.pace;
  if (dazzle === 0 || family !== 'parasite') return sees;
  return LANTERNS.some(({ x, y }, i) => !w.dimmed.includes(i) && isWithin(e.x - x, e.y - y, LANTERN_REACH))
    ? (1 - dazzle) * sees
    : sees;
}

/** `speed`: pixels per second, if it is not always the one its file says. */
export function moveTo(w: World, e: Enemy, x: number, y: number, speed = w.defOf(e).speed): void {
  const dx = x - e.x,
    dy = y - e.y,
    d = hypot(dx, dy);
  if (d < 0.5) return;
  const v = (speed * pace(w, e) * DT) / d;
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
  biteHeart(w, e, shared(w, damage));
}

/** Of a bite of those there are more of with more players. */
const shared = (w: World, damage: number): number =>
  damage * forTeam(BEAST.bittenByTeam[w.difficulty], w.activePlayers());

export function biteHeart(w: World, { kind }: Pick<Enemy, 'kind'>, damage: number): void {
  const taken = damage * (1 - w.shell().bark);
  w.hurtBeast(taken, kind);
  w.emit(Ev.HeartHurt, 0, 0, Math.round(taken));
}

/** Whom somebody goes for: a player, or for an awakened plant also a boss. */
export interface Prey {
  x: number;
  y: number;
  d: number;
  /** From how far it goes for them, if it is not the usual. */
  leash?: number;
}

export function nearestOf(w: World, e: Enemy): Prey | null {
  const { p, d } = w.nearestPlayer(e.x, e.y);
  return p && { x: p.mover.x, y: p.mover.y, d };
}

/** Whoever what wakes up follows from further than anybody else, or null if it does not hear them from there. */
function herderOf(w: World, e: Enemy): Prey | null {
  let best: Prey | null = null;
  for (const { id, mover, downed, absent } of w.players.values()) {
    const { leash } = w.statsOf(id);
    if (downed || absent || leash <= AWAKENED.leash) continue;
    const d = hypot(mover.x - e.x, mover.y - e.y);
    if (d <= leash && d < (best?.d ?? Infinity)) best = { x: mover.x, y: mover.y, d, leash };
  }
  return best;
}

/** Of an awakened plant: a boss that is close comes before any player, and whoever herds it, before the rest. */
export function preyOf(w: World, e: Enemy): Prey | null {
  for (const boss of w.enemies) {
    if (w.defOf(boss).family !== 'boss' || !canBeHurt(w, boss)) continue;
    const d = hypot(boss.x - e.x, boss.y - e.y);
    // To its side, and not to the middle of it.
    if (d < AWAKENED.hunts) return { x: boss.x, y: boss.y, d: Math.max(0, d - w.defOf(boss).radius) };
  }
  return herderOf(w, e) ?? nearestOf(w, e);
}
const canBeHurt = (w: World, e: Enemy): boolean => e.hp > 0 && !w.defOf(e).states[e.state].untouchable;

/**
 * An awakened plant goes for whoever is close (`prey`), and for the heart when nobody is: leaving it alone has a price. True
 * while it goes for the heart, and then it does nothing else. It ends the blow it has begun first.
 */
export function goLoose<State extends string>(w: World, e: Enemy<State | Loose | 'walk'>, prey: Prey | null): boolean {
  if (e.state === 'gnaw') {
    if (e.age < LOOSE.gnaw.ticks) return true;
    enter(e, 'loose');
    e.cooldown = sec(0.8);
    biteHeart(w, e, shared(w, AWAKENED.bite));
    return true;
  }
  const alone = !prey || prey.d > (prey.leash ?? AWAKENED.leash);
  if (alone && e.state === 'walk') enter(e, 'loose');
  if (!alone && e.state === 'loose') enter(e, 'walk');
  if (e.state !== 'loose') return false;
  if (!isAtHeart(w, e)) moveTo(w, e, 0, 0);
  else if (e.cooldown === 0) enter(e, 'gnaw');
  return true;
}

/** Keeps more or less that far from its prey, warns and fires. With nobody standing it goes for the heart. */
export function shootFrom<State extends string>(
  w: World,
  e: Enemy<State | Common>,
  prey: Prey | null,
  distance: number,
  volley: (aim: number) => ShotBirth[],
): void {
  if (!prey) {
    attackHeart(w, e);
    return;
  }
  recover(e);
  const { x, y, d } = prey;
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

/** Hurts whoever is that close. With `trample`, parasites and bosses too: people can use the awakened plants as a weapon,
 * and an armour does nothing against them. */
export function strikeAround(w: World, e: Enemy, reach: number, trample?: { radius: number; damage: number }): void {
  const { damage } = w.defOf(e);
  for (const p of w.players.values()) {
    if (hypot(p.mover.x - e.x, p.mover.y - e.y) < reach) w.hurtPlayer(p, damage);
  }
  if (!trample) return;
  for (const o of w.targets()) {
    const { family, radius } = w.defOf(o);
    if (o === e || (family !== 'parasite' && family !== 'boss')) continue;
    const dx = o.x - e.x,
      dy = o.y - e.y;
    if (hypot(dx, dy) < trample.radius + radius) w.trample(o, trample.damage, dx, dy, 120);
  }
}

/** The blow of a boss also takes that much life from everybody else that is that close: plants, and those that came with it. */
export function crushAround(w: World, e: Enemy, reach: number, damage: number): void {
  for (const o of w.targets()) {
    const { family, radius } = w.defOf(o);
    if (family !== 'boss' && isWithin(o.x - e.x, o.y - e.y, reach + radius))
      w.hurtEnemy(o, damage, o.x - e.x, o.y - e.y, 140, NO_OWNER);
  }
}

/** From the centre of an enemy of that radius to that of a player it touches. */
export const touching = (radius: number, margin: number): number => radius + PLAYER.radius + margin;

/** Of a boss: it has lost another of the parts of its life that end at `steps`, and no blow goes past the end of one. */
export function losesPart(e: Enemy, steps: readonly number[]): boolean {
  const left = steps[e.brood] * e.maxHp;
  if (!(e.hp <= left)) return false;
  Object.assign(e, { hp: left, burn: 0, brood: e.brood + 1 });
  return true;
}

export const isAtHeart = (w: World, e: Enemy): boolean => hypot(e.x, e.y) <= HEART_RADIUS + w.defOf(e).radius + 3;

/** Whether a boss has an awakened plant that close, or, if it minds them, somebody. */
export const isCrowded = (w: World, e: Enemy, near: number, mindsPeople = true): boolean =>
  (mindsPeople && w.nearestPlayer(e.x, e.y).d < near) ||
  w.enemies.some((o) => w.defOf(o).family === 'awakened' && isWithin(o.x - e.x, o.y - e.y, near));

/** Times what the blows of a boss do once the night should be over. */
export const rage = ({ overtime }: World, rages: number): number => 1 + (overtime / rages) ** 2;

/**
 * The middle of the bed that has the most to lose, or null: what has grown counts for twice as much (`isGrown` says from
 * when), and what is under the ice, for nothing. The nearest one of those alike.
 */
export function richest(
  w: World,
  { x, y }: Point,
  isGrown: (plot: Plot) => boolean,
  isTaken: (at: Point) => boolean,
): Point | null {
  let best = null,
    most = 0;
  for (let bed = 0; bed < w.plots.length; bed += BED_PLOTS) {
    const at = PLOTS[bed + 1];
    let worth = 0;
    for (let i = bed; i < bed + BED_PLOTS; i++) {
      const plot = w.plots[i];
      if (plot.stage !== Stage.Empty && !plot.frozen) worth += isGrown(plot) ? 2 : 1;
    }
    if (worth === 0 || isTaken(at)) continue;
    // Less than what one plant is worth: distance only decides between those alike.
    worth += 1 - (Math.abs(at.x - x) + Math.abs(at.y - y)) / 1200;
    if (worth > most) [most, best] = [worth, at];
  }
  return best;
}

/** Life that a plant leaves to a boss before its next part breaks. */
const HOLDS = 1;

/** Plants wear a boss out, but a team that does nothing else does not see it fall: its next part breaks off with a shot. */
export function wearOut(e: Enemy, damage: number, next = 0): void {
  e.hp = Math.max(e.hp, Math.min(next * e.maxHp + HOLDS, e.hp + damage));
}
