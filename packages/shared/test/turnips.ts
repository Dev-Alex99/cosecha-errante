import {
  BEAST,
  BOMB,
  BRISTLES,
  BURST,
  CROPS,
  Crop,
  DECOY,
  DT,
  ENEMIES,
  EnemyKind,
  PLOTS,
  Shot,
  Stage,
  sec,
  type Enemy,
  type World,
} from '../src/index.ts';
import { length } from './ground.ts';
import { hypot } from '../src/hypot.ts';

// What a bot thinks of a turnip stuck in the ground.

interface Point {
  readonly x: number;
  readonly y: number;
}
/** What it is worth that a parasite goes after it, besides what it gets hurt: on its way, at the heart or eating a plant. */
const CALLED = { usual: 4, atHeart: 20, eating: 15 };
/** Times that each one bites it before it bursts, more or less, and how many it stands at most. */
const BITES = { each: 1.5, most: (DECOY.lasts - DECOY.swells) / DECOY.bite };
/** How far behind them it is thrown, away from the heart. */
const BEHIND = 25;
const AT_HEART = 60;
/** Nor closer than this to a plant, which whoever comes would find on the way. */
const OFF_PLANTS = 30;
/** This close to a decoy they are all within one bomb. */
const GATHERED = 35;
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

/** Whether it is on its way to a decoy that will still be there: a bomb does more once all of them are around it. */
export const isGathering = (w: World, e: Enemy): boolean =>
  ENEMIES[e.kind].family === 'parasite' &&
  w.projectiles.some((s) => {
    const d = s.kind === Shot.Decoy && s.life > DECOY.swells + BOMB.flight ? hypot(s.x - e.x, s.y - e.y) : Infinity;
    return d < DECOY.reach && d > GATHERED;
  });

/** Who is around a decoy, one for each decoy: where a flare burns the most of them. */
export const biters = (w: World, foes: readonly Enemy[]): Enemy[] =>
  w.projectiles.flatMap((s) => {
    const near = s.kind === Shot.Decoy ? foes.find((e) => hypot(s.x - e.x, s.y - e.y) <= GATHERED) : undefined;
    return near ? [near] : [];
  });

const isOnPlants = (w: World, at: Point): boolean =>
  w.plots.some(({ stage }, i) => stage !== Stage.Empty && hypot(PLOTS[i].x - at.x, PLOTS[i].y - at.y) < OFF_PLANTS);

/** What the one that is thrown there gets. */
function callsFrom(w: World, at: Point, foes: readonly Enemy[]): number {
  let sum = 0;
  const called = foes.filter(
    (e) => ENEMIES[e.kind].family === 'parasite' && hypot(e.x - at.x, e.y - at.y) < DECOY.reach && !isCalled(w, e),
  );
  // What pricks whoever bites it, and then the burst: the more of them, the harder.
  const hurt = BRISTLES.damage + BURST.each * Math.min(BITES.most, called.length * BITES.each);
  for (const e of called)
    sum +=
      Math.min(e.hp, hurt) +
      (length(e.x, e.y) < AT_HEART ? CALLED.atHeart : e.state === 'eat' ? CALLED.eating : CALLED.usual);
  for (const e of foes) {
    if (ENEMIES[e.kind].family === 'boss' && hypot(e.x - at.x, e.y - at.y) < DECOY.calls)
      sum += FOUND[e.kind]?.[e.state] ?? 0;
  }
  return sum;
}

/** Each place to throw one from there, behind somebody, and what it is worth. */
export function luresFor(w: World, me: Point, foes: readonly Enemy[]): { at: Point; worth: number }[] {
  if (w.stock[Crop.Turnip] === 0) return [];
  return foes.flatMap((e) => {
    const far = length(e.x, e.y) || 1,
      at = { x: e.x * (1 + BEHIND / far), y: e.y * (1 + BEHIND / far) };
    return hypot(at.x - me.x, at.y - me.y) > DECOY.range || isOnPlants(w, at)
      ? []
      : [{ at, worth: callsFrom(w, at, foes) }];
  });
}

const LASTS = CROPS[Crop.Turnip].effect?.bristles ?? 0;
/** Whether the beast can have all the thorns of one more. */
export const hasRoom = (w: World): boolean => w.bristling <= BEAST.bristlingMax - LASTS;
/** Whether somebody is about to bite its heart and it has nothing to answer with. */
export const needsThorns = (w: World): boolean =>
  w.bristling < sec(1.5) &&
  w.enemies.filter((e) => ENEMIES[e.kind].family !== 'nest' && length(e.x, e.y) < AT_HEART * 1.5).length >= 2;
