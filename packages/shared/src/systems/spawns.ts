import {
  ARENA_RX,
  ARENA_RY,
  AWAKENED_MULT,
  BEAST,
  DAY_TICKS,
  LAST_NIGHT,
  LOOT_CHANCE,
  NESTS,
  NIGHT,
  NIGHT_TICKS,
  SPOILS,
  BED_PLOTS,
  PLOTS_OPEN,
  forTeam,
  sec,
  type Difficulty,
} from '../config.ts';
import {
  BIOMES,
  BOSSES,
  Boss,
  CROPS,
  ENEMIES,
  LOOT,
  Nest,
  PARASITES,
  SHOTS,
  type EnemyDef,
  type EnemyKind,
} from '../content/index.ts';
import { MINDS } from '../content/minds/index.ts';
import { Ev, Leg, NO_OWNER, Phase, type Enemy } from '../entities.ts';
import type { World } from '../world.ts';
import type { Assault } from './assaults.ts';
import { hypot } from '../hypot.ts';
import { offerBoons } from './boons.ts';
import { dayOfStretch, isLastStretch, isStop, waiting } from '../journey.ts';
import { sprout } from './plots.ts';
import { gainSap } from './sap.ts';
import { goDown, outlive, setOff } from './stretches.ts';

export type Point = Record<'x' | 'y', number>;

export interface Wave {
  /**
   * What is left to come this night over the edge, without those of the assault that was announced last. Below 0, what the
   * nests have too much of.
   */
  budget: number;
  timer: number;
  /** Ticks that the players have been there this day, all together. */
  worked: number;
  /** Nests laid this day. */
  laid: number;
  /** What was inside those broken since dawn. It counts at nightfall, before the rest open. */
  opened: number;
  /** Of the last night, the last one that was announced. */
  assault: Assault | null;
  /** Players the boss of the last night is made for: those who are there, and what it still remembers of the rest. */
  team: number;
}

export const createWave = (): Wave => ({ budget: 0, timer: 0, worked: 0, laid: 0, opened: 0, assault: null, team: 0 });

/** Nobody new comes over the edge after this tick of the night, unless they are too many to come in time. */
const LAST_IN = NIGHT_TICKS * 0.7;

export function stepClock(w: World, wave: Wave): void {
  w.clock++;
  if (w.leg === Leg.Return && w.clock === LAST_NIGHT.returns) {
    const { x, y } = atEdge(0);
    w.emit(Ev.Assault, x, y, Boss.LastQueen);
    w.spawnEnemy(Boss.LastQueen, x, y, true);
  }
  if (!w.night) wave.worked += w.activePlayers();
  forget(w, wave);
  if (w.clock < (w.night ? NIGHT_TICKS : DAY_TICKS)) return;
  if (w.night && w.enemies.some(isBoss)) {
    w.clock = NIGHT_TICKS;
    // The one that comes back has a patience of her own.
    w.overtime +=
      w.stretch > 1 && w.leg !== Leg.Return ? forTeam(LAST_NIGHT.angrier[w.difficulty], w.activePlayers()) : 1;
    return;
  }
  w.clock = 0;
  if (isStop(w)) {
    // They sleep on the way: the night after it is not played, nor is there anything to choose for it.
    setOff(w);
    startDay(w, wave);
    return;
  }
  if (w.leg === Leg.LastNight && isLastStretch(w)) {
    clearGround(w);
    // It is still night: who the light that comes in now belongs to, nobody knows yet.
    Object.assign(w, { leg: Leg.Return, overtime: 0 });
    sprout(w);
    w.beastHp += (BEAST.hp - w.beastHp) * LAST_NIGHT.relief;
    Object.assign(wave, { budget: 0, assault: null });
    return;
  }
  w.night = !w.night;
  // Whoever came back at the end of the night brought some with them. Nobody climbs by day.
  wave.budget = 0;
  if (w.night) {
    wave.budget = overTheEdge(w, wave);
    wave.timer = 0;
    // The last one is not told as the rest: that it is the last is what its `leg` says.
    if (w.leg === Leg.Road) w.emit(Ev.Night, 0, 0, w.day);
    else {
      w.leg = Leg.LastNight;
      wave.assault = null;
      wave.team = workers(w, wave);
      wave.budget *= lastNight(w, LAST_NIGHT.planned);
      for (const { kind } of bossesOf(w)) comeIn(w, kind, true);
    }
  } else if (w.leg === Leg.Return) {
    clearGround(w);
    outlive(w);
    w.phase = Phase.Won;
  } else if (w.leg === Leg.LastNight) {
    clearGround(w);
    outlive(w);
    goDown(w);
    wave.budget = 0;
    w.compost = w.shell().compost;
    offerBoons(w);
    w.emit(Ev.Dawn, 0, 0, w.day);
  } else {
    startDay(w, wave);
    offerBoons(w);
  }
}

function startDay(w: World, wave: Wave): void {
  w.day++;
  w.chronicle().today(w);
  layNests(w, wave);
  w.compost = w.shell().compost;
  w.emit(Ev.Dawn, 0, 0, w.day);
}

/** What a boss had called to the ground goes away with its night: nobody has to keep away from it any more. */
function clearGround(w: World): void {
  w.projectiles = w.projectiles.filter(
    ({ kind, owner }) => owner !== NO_OWNER || !(SHOTS[kind].lands || SHOTS[kind].stays),
  );
}

/** That of any night but the last one: they come little by little and from anywhere. */
export function stepSpawns(w: World, wave: Wave): void {
  if (wave.budget <= 0 || --wave.timer > 0) return;
  wave.timer = Math.min(sec(3), pace(w, wave.budget, LAST_IN));
  const { kind, def } = parasiteFor(w.day, w.random());
  wave.budget -= def.cost;
  comeIn(w, kind);
}

/** Ticks until the next one, so that they come little by little until that tick of the night. */
function pace(w: World, budget: number, until: number): number {
  return Math.max(8, Math.max(1, until - w.clock) / budget);
}

/** One for each player who is there. */
export function layNests(w: World, wave: Wave): void {
  const count = Math.max(1, w.activePlayers()),
    turn = w.random();
  Object.assign(wave, { worked: 0, laid: count, opened: 0 });
  for (let i = 0; i < count; i++) layNest(w, onRing((i + turn) / count));
  fillNests(w, wave, tonight(w, wave));
}

function layNest(w: World, { x, y }: Point): void {
  w.spawnEnemy(Nest.Nest, x, y, true);
}

const onRing = (turn: number): Point => {
  const a = turn * Math.PI * 2;
  return { x: Math.cos(a) * ARENA_RX * NESTS.ring, y: Math.sin(a) * ARENA_RY * NESTS.ring };
};

/** For the nest of whoever comes when it is already day: nothing may appear next to a player. */
const SPOTS = Array.from({ length: 24 }, (_, i) => onRing(i / 24));

function farthestSpot(w: World): Point {
  const taken: Point[] = [...[...w.players.values()].map(({ mover }) => mover), ...w.enemies.filter(isNest)];
  const room = (spot: Point): number => Math.min(...taken.map(({ x, y }) => hypot(x - spot.x, y - spot.y)));
  return SPOTS.reduce((best, spot) => (room(spot) > room(best) ? spot : best));
}

export const isNest = (e: Enemy): boolean => e.kind === Nest.Nest;
const isBoss = (e: Enemy): boolean => e.hp > 0 && ENEMIES[e.kind].family === 'boss';
const isShut = (e: Enemy): boolean => isNest(e) && e.state === 'shut';

/** Shares among the nests of the day their part of a night of `all`, and says how much is for each one. */
function fillNests(w: World, { laid }: Wave, all: number): number {
  const each = (all * NESTS.share) / laid;
  for (const e of w.enemies) if (isShut(e)) e.brood = each;
  return each;
}

/** At nightfall: all that comes that night, less what the nests had or have. */
function overTheEdge(w: World, wave: Wave): number {
  const all = tonight(w, wave),
    each = fillNests(w, wave, all),
    inside = w.enemies.filter(isShut).length * each;
  return all * (1 - NESTS.share) + (wave.laid * each - (wave.opened + inside));
}

/**
 * Whoever comes or goes by night counts for the part of it that is left. By day, whoever comes brings a nest if there are
 * fewer than players, and all of them hold what that team would get. So no moment is a good one to hide.
 */
export function changeTeam(w: World, wave: Wave, change: () => void): void {
  const before = tonight(w, wave);
  refit(w, wave, () => {
    change();
    // Whoever came when the night had begun is not remembered: they had done nothing to be missed for.
    wave.team = Math.max(wave.team, Math.min(w.activePlayers(), workers(w, wave)));
  });
  const now = tonight(w, wave);
  // Nothing comes to the village.
  if (w.phase !== Phase.Playing || isStop(w)) return;
  if (w.night) {
    // Squared, because those of the first seconds are few and the last ones find the rest still there.
    const left = Math.max(0, 1 - (w.clock / LAST_IN) ** 2),
      edge = w.leg === Leg.LastNight ? lastNight(w, LAST_NIGHT.planned) : 1;
    // The night of the one that comes back is over: its clock counts how long she has been there, and nobody else comes.
    if (w.leg === Leg.Return) return;
    // In the last night, the next assault brings them.
    wave.budget += (now - before) * left * (NESTS.share + (1 - NESTS.share) * edge);
    return;
  }
  for (; wave.laid < w.activePlayers(); wave.laid++) layNest(w, farthestSpot(w));
  fillNests(w, wave, now);
}

/**
 * Those who stay do not have to beat a boss made for more: with that change of the team it is another one, and what it had
 * lost, as a part of its life, stays the same.
 */
function refit(w: World, wave: Wave, change: () => void): void {
  const bosses = w.enemies.filter(isBoss),
    lives = bosses.map((e) => lifeOf(w, wave, ENEMIES[e.kind]));
  change();
  bosses.forEach((e, i) => {
    const times = lifeOf(w, wave, ENEMIES[e.kind]) / lives[i];
    Object.assign(e, { hp: e.hp * times, maxHp: e.maxHp * times });
  });
}

/**
 * Little by little, so that a cut in the network or hiding for a while changes almost nothing. Coming back undoes it. Only a
 * boss looks at it, and each last night says it again.
 */
function forget(w: World, wave: Wave): void {
  const here = w.activePlayers();
  if (wave.team > here + 0.01) refit(w, wave, () => void (wave.team += (here - wave.team) / LAST_NIGHT.forgets));
}

/** What stays, or goes with it, when that one dies. */
export function leaves(w: World, wave: Wave, e: Enemy): void {
  const def = ENEMIES[e.kind],
    { x, y } = e;
  if (def.family === 'awakened') {
    gainSap(w);
    const units = CROPS[def.crop].yield * AWAKENED_MULT;
    for (let i = 0; i < units; i++) w.dropPickup(def.crop, x, y);
  } else if (def.family === 'parasite' && w.random() < LOOT_CHANCE) {
    const loot = LOOT.filter((crop) => w.seeds.includes(crop));
    w.dropPickup(loot[Math.floor(w.random() * loot.length)], x, y);
  } else if (def.family === 'nest') {
    wave.opened += e.brood;
    MINDS[e.kind].crack?.(e);
  }
  // With it the night is over.
  else if (def.family === 'boss') {
    w.clock = NIGHT_TICKS;
    MINDS[e.kind].falls?.(w);
    w.spoils.push({ x, y, yields: MINDS[e.kind].yields ?? 0, left: SPOILS.lands });
  }
}

export function hatch(w: World, wave: Wave, nest: Enemy): void {
  const { kind, def } = parasiteFor(w.day, w.random());
  // When less than a whole one is left, it comes that often.
  const comes = w.random() * def.cost < nest.brood;
  nest.cooldown = w.night ? Math.min(NESTS.everyAtNight, Math.round(pace(w, nest.brood, NESTS.empty))) : NESTS.every;
  nest.brood -= def.cost;
  if (nest.brood <= 0) nest.hp = 0;
  if (w.night && wave.budget < 0) {
    // Those it was for are gone.
    wave.budget += def.cost;
    return;
  }
  // Never two in the same place: nothing would separate them.
  if (comes) w.spawnEnemy(kind, nest.x + w.random() * 8 - 4, nest.y + w.random() * 8 - 4);
}

/** Over the edge of the shell, from anywhere. */
function comeIn(w: World, kind: EnemyKind, force = false): void {
  const { x, y } = anywhere(w);
  w.spawnEnemy(kind, x, y, force);
}

export const anywhere = (w: World): Point => atEdge(w.random() * Math.PI * 2);
export const atEdge = (angle: number): Point => ({ x: Math.cos(angle) * ARENA_RX, y: Math.sin(angle) * ARENA_RY });

/** Who comes on that night for that draw, from 0 to 1: each one as often as its weight says. */
export function parasiteFor(night: number, draw: number): (typeof PARASITES)[number] {
  const coming = PARASITES.map((parasite) => {
    const { nights } = parasite.def;
    return { parasite, weight: nights[Math.min(night, nights.length) - 1] };
  }).filter(({ weight }) => weight > 0);
  let left = draw * coming.reduce((sum, { weight }) => sum + weight, 0);
  return (coming.find(({ weight }) => (left -= weight) <= 0) ?? coming[0]).parasite;
}

/** How many the enemies that are born now are made for: hiding while they come does not make them weaker. */
function teamOf(w: World, wave: Wave): number {
  return Math.max(w.activePlayers(), workers(w, wave));
}

/** Just born, with nothing done to it yet. */
export function createEnemy(w: World, wave: Wave, kind: EnemyKind, x: number, y: number): Enemy {
  const def = ENEMIES[kind];
  const hp = lifeOf(w, wave, def);
  return {
    id: w.newId(),
    kind,
    x,
    y,
    hp,
    maxHp: hp,
    kx: 0,
    ky: 0,
    state: Object.keys(def.states)[0],
    age: 0,
    cooldown: sec(0.7),
    brood: 0,
    dx: 0,
    dy: 0,
    alone: 0,
    burn: 0,
    embers: false,
    crying: 0,
    wept: 0,
    thorns: false,
    hurt: 0,
    lastHitBy: NO_OWNER,
  };
}

/** The life with which one is born now. */
export function lifeOf(w: World, wave: Wave, def: EnemyDef): number {
  // One unit breaks a nest, however many they are.
  if (def.family === 'nest') return def.hp;
  if (def.family === 'boss') {
    const { toughness = LAST_NIGHT.toughness } = def;
    // It is made for the first two stretches, and in the third it is a little more. The one that comes back is made for it.
    const isLater = isLastStretch(w) && w.leg !== Leg.Return,
      active = w.activePlayers();
    const night = (players: number): number =>
      nightBudget(dayOfStretch(w), players, w.difficulty, Math.min(w.stretch, 1)) *
      forTeam(toughness[w.difficulty], players) *
      (isLater ? forTeam(LAST_NIGHT.later[w.difficulty], players) : 1);
    const here = night(active),
      beds = PLOTS_OPEN.indexOf(w.plots.length - w.shell().beds * BED_PLOTS) + 1;
    // The beds of whoever left stay and arm the rest. Whoever has worked all day and then hides has done much more.
    const left = LAST_NIGHT.leftBeds * (night(Math.min(beds, LAST_NIGHT.tends[w.difficulty] * active)) - here),
      gone = LAST_NIGHT.justGone * (night(Math.max(wave.team, active)) - here);
    // For as many as have played it: with fewer it is a larger part, and somebody leaving would make it harder.
    const beside = isLater ? forTeam(LAST_NIGHT.beforeHer[w.difficulty], Math.max(beds, active)) : 1;
    return def.hp * def.takes * beside * (here + Math.max(0, left, gone));
  }
  return def.hp * (1 + 0.15 * Math.max(0, teamOf(w, wave) - 1));
}

/** Those that come the last night of this stretch. The only place that says which. The Queen does not come twice. */
const bossesOf = (w: World): typeof BOSSES =>
  // The last one has her own moment: see `Leg.Return`.
  BOSSES.filter(
    ({ kind }) => kind !== Boss.LastQueen && waiting(BIOMES[w.biome].boss, isLastStretch(w)).includes(kind),
  );

/** What comes over the edge the last night, times that of any other night like it. */
export const lastNight = (w: World, byTeam: readonly (readonly number[])[]): number =>
  bossesOf(w).reduce(
    (rest, { def }) => rest * (1 - def.takes) * forTeam(LAST_NIGHT.besideBoss[w.difficulty], w.activePlayers()),
    1,
  ) *
  forTeam(byTeam[w.difficulty], w.activePlayers()) *
  (1 + LAST_NIGHT.late * Math.max(0, dayOfStretch(w) - LAST_NIGHT.expected));

/** Players there have been this day, on average: until now, or the whole day once it is night. */
const workers = (w: World, { worked }: Wave): number => worked / (w.night ? DAY_TICKS : Math.max(1, w.clock));

/** All the enemies of this night, in nests or not. By day, as if nobody came or went until it is over. */
export function tonight(w: World, wave: Wave): number {
  const night = (players: number): number => budgetFor(w, players);
  const here = night(w.activePlayers());
  if (!w.night) return here;
  return here + NIGHT.forTheGone * Math.max(0, night(workers(w, wave)) - here);
}

/** Presupuesto de enemigos de cada noche. The day is that of its stretch, and `stretch` starts from 0. */
export function nightBudget(day: number, players: number, difficulty: Difficulty, stretch = 0): number {
  const { perDay, byStretch, byTeam } = NIGHT;
  const team = forTeam(byTeam[difficulty], players) * forTeam(byStretch[difficulty][stretch], players);
  return day * perDay * team;
}

/** That of this day for that many players. */
const budgetFor = (w: World, players: number): number => nightBudget(dayOfStretch(w), players, w.difficulty, w.stretch);
