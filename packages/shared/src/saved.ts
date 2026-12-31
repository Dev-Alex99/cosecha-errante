import {
  BARN_MOST,
  BEAST,
  DAY_TICKS,
  DRAWN,
  MAX_PLAYERS,
  PLAYER,
  PLOTS,
  PLOTS_OPEN,
  STOP,
  STRETCHES,
  Stage,
  isDifficulty,
  type Difficulty,
  type Route,
} from './config.ts';
import { CROPS, isBiome, isBoon, isCrop, isUpgrade, type BoonId, type UpgradeId } from './content/index.ts';
import { Leg, Phase, type Plot } from './entities.ts';
import { isStop } from './journey.ts';
import { VALLEY } from './systems/stretches.ts';
import { emptyPlot } from './systems/plots.ts';
import { isRecord, mendVillage, type Village } from './village.ts';
import type { World } from './world.ts';

/** What each one has, by their seat. No names: whoever comes back takes the one of their seat, or one that nobody took. */
export interface Traveller {
  readonly id: number;
  readonly hp: number;
  readonly upgrades: readonly UpgradeId[];
  readonly offer: readonly UpgradeId[];
}

/**
 * A journey that waits at the village. Only there can it stop: nobody comes for the beast, and what there is fits in here.
 * What is on the ground is lost, and what somebody had voted.
 */
export interface Journey {
  readonly seed: number;
  readonly route: Route;
  readonly difficulty: Difficulty;
  readonly stretch: number;
  readonly since: number;
  readonly day: number;
  /** What the day had gone on for: stopping does not make it longer. */
  readonly clock: number;
  readonly beastHp: number;
  readonly food: number;
  readonly content: boolean;
  readonly sap: number;
  readonly boons: readonly BoonId[];
  readonly choice: readonly BoonId[];
  readonly compost: number;
  readonly stock: readonly number[];
  readonly plots: readonly Readonly<Plot>[];
  readonly players: readonly Traveller[];
}

/** All that a group finds again another day. */
export interface Saved {
  readonly v: 1;
  readonly village: Village;
  readonly journey: Journey | null;
}

/** Null if it is not at a village: nowhere else can it wait. */
export function journeyOf(w: World): Journey | null {
  if (w.phase !== Phase.Playing || !isStop(w)) return null;
  const { seed, route, difficulty, stretch, since, day, beastHp, food, content, sap, boons, compost } = w;
  return {
    seed,
    route,
    difficulty,
    stretch,
    since,
    day,
    beastHp,
    food,
    content,
    sap,
    boons,
    compost,
    // On the way down the beast has not got there yet, and without those who were ready the day would go on.
    clock: Math.max(STOP.arrives, w.clock - w.hurry.jumped),
    choice: [...w.choice],
    stock: [...w.stock],
    plots: w.plots.map((plot) => ({ ...plot })),
    players: w.travellers().map(({ id, hp, upgrades, offer }) => ({ id, hp, upgrades, offer: [...offer] })),
  };
}

/** What there is after this moment for whoever comes back. */
export const savedOf = (w: World): Saved => ({ v: 1, village: w.village, journey: journeyOf(w) });

/** Everything of the journey but its players, in a world that has its seed and has not started. */
export function resume(w: World, journey: Journey): void {
  const { route, difficulty, stretch, since, day, clock, beastHp, food, content, sap, boons, compost } = journey;
  Object.assign(w, { route, difficulty, stretch, since, day, clock, beastHp, food, content, sap, boons, compost });
  w.leg = Leg.Village;
  w.biome = VALLEY;
  w.choice = [...journey.choice];
  w.stock = [...journey.stock];
  w.plots.splice(0, Infinity, ...journey.plots.map((plot) => ({ ...plot })));
  // Chance starts with the seed: otherwise, this day would have the same luck as the first one.
  for (let i = 0; i < day; i++) w.random();
}

/** What is read is not what it should be. */
class Unreadable extends Error {}

/** A number that another version of the game may have written with other limits. */
function number(raw: unknown, least: number, most: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) throw new Unreadable();
  return Math.max(least, Math.min(most, raw));
}
function whole(raw: unknown, least: number, most: number): number {
  if (!Number.isInteger(raw)) throw new Unreadable();
  return number(raw, least, most);
}
function sure(raw: unknown): boolean {
  if (typeof raw !== 'boolean') throw new Unreadable();
  return raw;
}
function one<T>(raw: unknown, is: (raw: unknown) => raw is T): T {
  if (!is(raw)) throw new Unreadable();
  return raw;
}
function list<T>(raw: unknown, most: number, read: (raw: unknown) => T): T[] {
  if (!Array.isArray(raw) || raw.length > most) throw new Unreadable();
  return raw.map(read);
}
const upgrades = (raw: unknown): UpgradeId[] => [...new Set(list(raw, IDS_MOST, (id) => one(id, isUpgrade)))];
const boons = (raw: unknown): BoonId[] => list(raw, IDS_MOST, (id) => one(id, isBoon));
/** Far more than any journey gives. */
const IDS_MOST = 60;

const STAGES: ReadonlySet<unknown> = new Set(Object.values(Stage));
function plot(raw: unknown): Plot {
  if (!isRecord(raw) || !STAGES.has(raw.stage) || typeof raw.crop !== 'number' || !isCrop(raw.crop))
    throw new Unreadable();
  return {
    stage: Number(raw.stage),
    crop: raw.crop,
    t: number(raw.t, 0, DAY_TICKS),
    patience: number(raw.patience, 1, 10),
    compost: sure(raw.compost),
  };
}

function traveller(raw: unknown): Traveller {
  if (!isRecord(raw)) throw new Unreadable();
  return {
    id: whole(raw.id, 0, MAX_PLAYERS - 1),
    hp: number(raw.hp, 0, PLAYER.hp),
    upgrades: upgrades(raw.upgrades),
    offer: upgrades(raw.offer),
  };
}

function readJourney(raw: unknown): Journey {
  if (!isRecord(raw)) throw new Unreadable();
  // The last stretch has no village after it.
  const day = whole(raw.day, 1, 1000),
    stock = list(raw.stock, 100, (units) => whole(units, 0, BARN_MOST)),
    plots = list(raw.plots, 100, plot),
    players = list(raw.players, MAX_PLAYERS, traveller);
  if (new Set(players.map(({ id }) => id)).size < players.length) throw new Unreadable();
  return {
    seed: whole(raw.seed, 0, 2 ** 32 - 1),
    route: raw.route === DRAWN ? DRAWN : one(raw.route, isBiome),
    difficulty: one(raw.difficulty, isDifficulty),
    stretch: whole(raw.stretch, 0, STRETCHES - 2),
    since: whole(raw.since, 1, day),
    day,
    clock: whole(raw.clock, STOP.arrives, DAY_TICKS - 1),
    beastHp: number(raw.beastHp, 1, BEAST.hp),
    food: number(raw.food, 0, BEAST.foodMax),
    content: sure(raw.content),
    sap: whole(raw.sap, 0, 10_000),
    boons: boons(raw.boons),
    choice: boons(raw.choice),
    compost: whole(raw.compost, 0, PLOTS.length),
    // A later version of the game may have more crops, or more plots.
    stock: CROPS.map((_, crop) => stock[crop] ?? 0),
    plots: Array.from(
      { length: Math.min(PLOTS.length, Math.max(PLOTS_OPEN[0], plots.length)) },
      (_, i) => plots[i] ?? emptyPlot(),
    ),
    players,
  };
}

/**
 * What comes from a file or from the browser, as this version of the game can go on with it: what only has other limits
 * gets those of now. Null if it cannot be understood, and then whoever keeps it must not write over it.
 */
export function readSaved(raw: unknown): Saved | null {
  if (!isRecord(raw) || raw.v !== 1) return null;
  const village = mendVillage(raw.village);
  if (!village) return null;
  try {
    return { v: 1, village, journey: raw.journey === null ? null : readJourney(raw.journey) };
  } catch (error) {
    if (error instanceof Unreadable) return null;
    throw error;
  }
}
