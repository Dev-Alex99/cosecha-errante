import {
  ARENA_RX,
  ARENA_RY,
  BARN_MOST,
  BEAST,
  DAY_TICKS,
  DRAWN,
  MAX_PLAYERS,
  PLAYER,
  PLOTS,
  PLOTS_OPEN,
  SPOILS,
  STOP,
  STRETCHES,
  Stage,
  isDifficulty,
  type Difficulty,
  type Route,
} from './config.ts';
import {
  BOSSES,
  CROPS,
  isBiome,
  isBoon,
  isBuilding,
  Guest,
  isCrop,
  isFeat,
  isGuest,
  isUpgrade,
  type BiomeId,
  type BoonId,
  type BossKind,
  type FeatId,
  type GuestId,
  type UpgradeId,
} from './content/index.ts';
import type { Past } from './chronicle.ts';
import { Leg, Phase, type Plot } from './entities.ts';
import { isStop } from './journey.ts';
import { clampToArena } from './movement.ts';
import { USUAL_SEEDS, canAskFor, inOrder, isSeeds, type Seeds } from './seeds.ts';
import { computeShell } from './shell.ts';
import { layDown, spoilsOf, type Spoil } from './systems/pickups.ts';
import { canHave, canOffer } from './systems/sap.ts';
import { VALLEY } from './systems/stretches.ts';
import { emptyPlot } from './systems/plots.ts';
import type { Culprit, DayTale, Harm } from './tale.ts';
import { isRecord, mendVillage, type Village } from './village.ts';
import type { World } from './world.ts';

/** What each one has, by their seat. No names: whoever comes back takes the one of their seat, or one that nobody took. */
export interface Traveller {
  readonly id: number;
  readonly hp: number;
  readonly upgrades: readonly UpgradeId[];
  readonly offer: readonly UpgradeId[];
  readonly guest: GuestId;
  readonly hat: FeatId | null;
}

/**
 * A journey that waits at the village. Only there can it stop: nobody comes for the beast, and what there is fits in here.
 * Of what is on the ground, only what a boss left is still there. What somebody had voted is lost.
 */
export interface Journey {
  readonly seed: number;
  readonly route: Route;
  readonly turn: BiomeId | null;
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
  /** The crops that it carries. */
  readonly seeds: Seeds;
  readonly stock: readonly number[];
  readonly plots: readonly Readonly<Plot>[];
  /** What a boss left and nobody has picked up. */
  readonly pickups: readonly Spoil[];
  readonly players: readonly Traveller[];
  /** For the end of the journey, which tells all of it. */
  readonly past: Past;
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
  const { seed, route, turn, difficulty, stretch, since, day, beastHp, food, content, sap, boons, compost, seeds } = w;
  return {
    seed,
    route,
    turn,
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
    seeds,
    // On the way down the beast has not got there yet, and without those who were ready the day would go on.
    clock: Math.max(STOP.arrives, w.clock - w.hurry.jumped),
    choice: [...w.choice],
    stock: [...w.stock],
    plots: w.plots.map((plot) => ({ ...plot })),
    pickups: [
      ...w.pickups.flatMap(({ crop, x, y, lives, stays }) => (stays ? lives.map(() => ({ crop, x, y })) : [])),
      // It may still be in the air on the way down.
      ...w.spoils.flatMap((one) => spoilsOf(one, seeds)),
    ],
    players: w
      .travellers()
      .map(({ id, hp, upgrades, offer, guest, hat }) => ({ id, hp, upgrades, offer: [...offer], guest, hat })),
    past: w.chronicle().before,
  };
}

/** What there is after this moment for whoever comes back. */
export const savedOf = (w: World): Saved => ({ v: 1, village: w.village, journey: journeyOf(w) });

/** Everything of the journey but its players, in a world that has its seed and has not started. It is the world's from then on. */
export function resume(w: World, { past, pickups, ...journey }: Journey): void {
  w.chronicle().goOn(past);
  for (const spoil of pickups) layDown(w, spoil);
  Object.assign(w, {
    ...journey,
    leg: Leg.Village,
    biome: VALLEY,
    players: w.players,
  });
  // Chance starts with the seed: otherwise, this day would have the same luck as the first one.
  for (let i = 0; i < journey.day; i++) w.random();
}

/** Otherwise, what is read is not what it should be, and none of it is good. */
function must(ok: boolean): asserts ok {
  if (!ok) throw new Error('it cannot be read');
}
/** A number that another version of the game may have written with other limits. */
function number(raw: unknown, least: number, most: number): number {
  must(typeof raw === 'number');
  return Math.max(least, Math.min(most, raw));
}
function whole(raw: unknown, least: number, most: number): number {
  must(Number.isInteger(raw));
  return number(raw, least, most);
}
function sure(raw: unknown): boolean {
  must(typeof raw === 'boolean');
  return raw;
}
function one<T>(raw: unknown, is: (raw: unknown) => raw is T): T {
  must(is(raw));
  return raw;
}
function list<T>(raw: unknown, most: number, read: (raw: unknown) => T): T[] {
  must(Array.isArray(raw) && raw.length <= most);
  return raw.map(read);
}
/** At most, far more of them than any journey gives. */
const ids = <T>(raw: unknown, is: (raw: unknown) => raw is T): T[] => list(raw, 60, (id) => one(id, is));

const STAGES: ReadonlySet<unknown> = new Set(Object.values(Stage));
function plot(raw: unknown): Plot {
  must(isRecord(raw) && STAGES.has(raw.stage) && typeof raw.crop === 'number' && isCrop(raw.crop));
  return {
    stage: Number(raw.stage),
    crop: raw.crop,
    t: number(raw.t, 0, DAY_TICKS),
    patience: number(raw.patience, 1, 10),
    compost: sure(raw.compost),
    // It is not in those saved before the workshop.
    wild: raw.wild === true,
    // When the White Hunger falls, all her ice melts.
    frozen: false,
  };
}

function traveller(raw: unknown): Traveller {
  must(isRecord(raw));
  return {
    id: whole(raw.id, 0, MAX_PLAYERS - 1),
    hp: number(raw.hp, 0, PLAYER.hp),
    upgrades: ids(raw.upgrades, isUpgrade),
    offer: ids(raw.offer, isUpgrade),
    // Those of before the inn were all the same.
    guest: raw.guest === undefined ? Guest.Usual : one(raw.guest, isGuest),
    // And nobody wore anything, or it is one that this version does not have.
    hat: isFeat(raw.hat) ? raw.hat : null,
  };
}

function spoil(raw: unknown): Spoil {
  must(isRecord(raw) && typeof raw.crop === 'number' && isCrop(raw.crop));
  const at = { x: number(raw.x, -ARENA_RX, ARENA_RX), y: number(raw.y, -ARENA_RY, ARENA_RY) };
  clampToArena(at, 8);
  return { crop: raw.crop, ...at };
}

/**
 * Only with what the game could have offered them: nobody writes in a file what their village does not make. But whoever
 * has more of the workshop than what is offered now keeps them: they chose them when it was.
 */
function mendTraveller(one: Traveller, seeds: Seeds, crafts: number): Traveller {
  const upgrades: UpgradeId[] = [];
  for (const id of one.upgrades) if (canHave(id, upgrades, seeds, crafts)) upgrades.push(id);
  return { ...one, upgrades, offer: one.offer.filter((id) => canOffer(id, upgrades, seeds, crafts)) };
}

const isBoss = (raw: unknown): raw is BossKind => BOSSES.some(({ kind }) => kind === raw);
const isCulprit = (raw: unknown): raw is Culprit =>
  raw === 'hunger' || raw === 'alone' || raw === 'parasites' || raw === 'plants' || isBoss(raw);
/** More than anything there can be in a day. */
const LOTS = 1e6;

function harm(raw: unknown): Harm {
  must(isRecord(raw));
  return { by: one(raw.by, isCulprit), night: sure(raw.night), life: number(raw.life, 0, LOTS) };
}
function page(raw: unknown): DayTale {
  must(isRecord(raw));
  const count = (n: unknown): number => whole(n, 0, LOTS);
  return {
    day: whole(raw.day, 1, 1000),
    stretch: whole(raw.stretch, 0, STRETCHES - 1),
    harvested: count(raw.harvested),
    saved: count(raw.saved),
    awakened: count(raw.awakened),
    ...(raw.falls !== undefined && { falls: count(raw.falls) }),
    shot: count(raw.shot),
    fed: count(raw.fed),
    given: count(raw.given),
    killed: count(raw.killed),
    harm: list(raw.harm, 20, harm),
    fell: ids(raw.fell, isBoss),
    built: ids(raw.built, isBuilding),
  };
}
function readPast(raw: unknown): Past {
  // Those of before the end told anything.
  if (raw === undefined) return { days: [], ran: 0, healed: 0 };
  must(isRecord(raw));
  return { days: list(raw.days, 1000, page), ran: number(raw.ran, 0, LOTS), healed: number(raw.healed, 0, LOTS) };
}

function readJourney(raw: unknown, village: Village): Journey {
  must(isRecord(raw));
  // The last stretch has no village after it.
  const day = whole(raw.day, 1, 1000),
    stock = list(raw.stock, 100, (units) => whole(units, 0, BARN_MOST)),
    plots = list(raw.plots, 100, plot),
    players = list(raw.players, MAX_PLAYERS, traveller),
    boons = ids(raw.boons, isBoon),
    // Those of before could not choose, and nobody carries what their village does not have.
    said = raw.seeds === undefined ? USUAL_SEEDS : inOrder(one(raw.seeds, isSeeds)),
    seeds = canAskFor(said, village) ? said : USUAL_SEEDS,
    { crafts } = computeShell(boons, village);
  must(new Set(players.map(({ id }) => id)).size === players.length);
  return {
    seed: whole(raw.seed, 0, 2 ** 32 - 1),
    route: raw.route === DRAWN ? DRAWN : one(raw.route, isBiome),
    // Until the lookout there was none.
    turn: raw.turn == null ? null : one(raw.turn, isBiome),
    difficulty: one(raw.difficulty, isDifficulty),
    stretch: whole(raw.stretch, 0, STRETCHES - 2),
    since: whole(raw.since, 1, day),
    day,
    clock: whole(raw.clock, STOP.arrives, DAY_TICKS - 1),
    beastHp: number(raw.beastHp, 1, BEAST.hp),
    food: number(raw.food, 0, BEAST.foodMax),
    content: sure(raw.content),
    sap: whole(raw.sap, 0, 10_000),
    boons,
    choice: ids(raw.choice, isBoon),
    compost: whole(raw.compost, 0, PLOTS.length),
    seeds,
    // A later version of the game may have more crops, or more plots.
    stock: CROPS.map((_, crop) => (isCrop(crop) && seeds.includes(crop) ? (stock[crop] ?? 0) : 0)),
    plots: Array.from({ length: Math.min(PLOTS.length, Math.max(PLOTS_OPEN[0], plots.length)) }, (_, i) =>
      plots[i]?.stage === Stage.Empty || seeds.includes(plots[i]?.crop) ? plots[i] : emptyPlot(),
    ),
    // Until then they ran out like the rest. No boss leaves more.
    pickups: list(raw.pickups ?? [], 100, spoil)
      .filter(({ crop }) => seeds.includes(crop))
      .slice(0, SPOILS.slots),
    players: players.map((one) => mendTraveller(one, seeds, crafts)),
    past: readPast(raw.past),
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
    return { v: 1, village, journey: raw.journey === null ? null : readJourney(raw.journey, village) };
  } catch {
    return null;
  }
}
