import { BEAST, CROPS, Crop, DECOY, DT, ENEMIES, EnemyKind, Shot, sec, type Enemy, type World } from '../src/index.ts';
import { length } from './ground.ts';
import { hypot } from '../src/hypot.ts';

// What a bot thinks of a turnip stuck in the ground.

interface Point {
  readonly x: number;
  readonly y: number;
}
/** What it is worth that a parasite goes after it: for those on their way, at the heart or eating a plant. */
const CALLED = { usual: 9, atHeart: 26, eating: 20 };
/** How far behind them it is thrown, away from the heart. */
const BEHIND = 45;
const AT_HEART = 60;
/** What it is worth that a boss finds it, in the states in which it takes something away from them. */
const FOUND: Partial<Record<EnemyKind, Partial<Record<string, number>>>> = {
  [EnemyKind.NestQueen]: { walk: 70, sniff: 90, eat: 90 },
  [EnemyKind.LastQueen]: { walk: 70, sniff: 90, eat: 90 },
  [EnemyKind.EmberColossus]: { stoke: 60 },
  [EnemyKind.WhiteHunger]: { stalk: 90, inhale: 130, crave: 130 },
};

/** Whether there is already one there, or on its way. */
export const isCalled = (w: World, at: Point): boolean =>
  w.projectiles.some((s) => {
    const left = s.kind === Shot.Turnip ? s.life * DT : 0;
    const counts = s.kind === Shot.Turnip || (s.kind === Shot.Decoy && s.life > sec(1));
    return counts && hypot(s.x + s.vx * left - at.x, s.y + s.vy * left - at.y) < DECOY.reach;
  });

/** What the one that is thrown there gets. */
function callsFrom(w: World, at: Point, foes: readonly Enemy[]): number {
  let sum = 0;
  for (const e of foes) {
    const d = hypot(e.x - at.x, e.y - at.y),
      { family } = ENEMIES[e.kind];
    if (family === 'boss') sum += d < DECOY.calls ? (FOUND[e.kind]?.[e.state] ?? 0) : 0;
    else if (family === 'parasite' && d < DECOY.reach && !isCalled(w, e))
      sum += length(e.x, e.y) < AT_HEART ? CALLED.atHeart : e.state === 'eat' ? CALLED.eating : CALLED.usual;
  }
  return sum;
}

/** Each place to throw one from there, behind somebody, and what it is worth. */
export function luresFor(w: World, me: Point, foes: readonly Enemy[]): { at: Point; worth: number }[] {
  if (w.stock[Crop.Turnip] === 0) return [];
  return foes.flatMap((e) => {
    const far = length(e.x, e.y) || 1,
      at = { x: e.x * (1 + BEHIND / far), y: e.y * (1 + BEHIND / far) };
    return hypot(at.x - me.x, at.y - me.y) > DECOY.range ? [] : [{ at, worth: callsFrom(w, at, foes) }];
  });
}

const LASTS = CROPS[Crop.Turnip].effect?.bristles ?? 0;
/** Whether the beast can have all the thorns of one more. */
export const hasRoom = (w: World): boolean => w.bristling <= BEAST.bristlingMax - LASTS;
/** Whether somebody is about to bite its heart and it has nothing to answer with. */
export const needsThorns = (w: World): boolean =>
  w.bristling < sec(1.5) &&
  w.enemies.filter((e) => ENEMIES[e.kind].family !== 'nest' && length(e.x, e.y) < AT_HEART * 1.5).length >= 2;
