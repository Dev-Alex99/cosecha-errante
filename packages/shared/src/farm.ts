import {
  ARENA_RX,
  BEAST,
  BED_PLOTS,
  COMPOST_GROWTH,
  DOOR_REACH,
  MOUTH,
  PLAYER,
  PLOTS,
  RESTLESS_MULT,
  Stage,
  roomIn,
} from './config.ts';
import {
  BARROW,
  BIOMES,
  BUILDINGS,
  Biome,
  CROPS,
  WILD,
  isBuilding,
  type BiomeId,
  type BuildingId,
  type CropKind,
} from './content/index.ts';
import { Deed, Ev, Leg, Phase, type GameEvent, type Plot } from './entities.ts';
import { hypot } from './hypot.ts';
import type { Mover } from './movement.ts';
import type { ShellStats } from './shell.ts';
import type { PlayerStats } from './stats.ts';
import { wanted, type Village } from './village.ts';
import type { World } from './world.ts';

// What is asked of the farm, on the server and in the client, which shows what a player does without waiting for it. What
// happens in it by itself is in systems/plots.ts.

/** The farm as the server has it, or as the client sees it. */
export interface Farm {
  phase: number;
  leg: Leg;
  food: number;
  stock: number[];
  plots: { stage: number; crop: CropKind; frozen: boolean; wild: boolean }[];
}

/** What the interact key does in a place. `crop`: the one that is planted, given to the beast, watered or harvested. */
export interface Chore {
  deed:
    | typeof Deed.Feed
    | typeof Deed.Plant
    | typeof Deed.Water
    | typeof Deed.Harvest
    | typeof Deed.Give
    | typeof Deed.Eat;
  crop: CropKind;
  /** -1 if it is not in a plot. */
  plot: number;
  /** Of the village, where something is handed over: the crop or, if there is one, that relic. */
  building?: BuildingId;
  /** It is thrown to the beast, from where they stand. */
  afar?: true;
  relic?: BiomeId;
}

/** The building whose door is that close, or null. Only while the beast lies beside the village. */
export function doorAt({ leg }: Pick<Farm, 'leg'>, x: number, y: number): BuildingId | null {
  if (leg !== Leg.Village) return null;
  for (const [key, { at }] of Object.entries(BUILDINGS)) {
    const id = Number(key);
    if (isBuilding(id) && hypot(x - at.x, y - at.y) < DOOR_REACH) return id;
  }
  return null;
}

/**
 * Whether the beast can be fed from there. Its head is over the edge of the shell, so whoever goes from `MOUTH` to that
 * edge only gets closer to it: until the edge it is as at that point. Towards the farm it goes no farther than `r`.
 */
export const isAtMouth = (x: number, y: number): boolean =>
  x <= ARENA_RX && hypot(Math.min(0, x - MOUTH.x), y - MOUTH.y) < MOUTH.r;

/** Whether whoever throws the food can do it from there, if there is nothing closer for the key to do. */
export const canThrow = (
  { stock, food }: Pick<Farm, 'stock' | 'food'>,
  x: number,
  y: number,
  crop: CropKind,
  { mouthReach }: Pick<PlayerStats, 'mouthReach'>,
): boolean => stock[crop] > 0 && food < BEAST.foodMax - 1 && hypot(x - MOUTH.x, y - MOUTH.y) < mouthReach;

/** Whoever can eat now, as they are. */
export interface Eater {
  hp: number;
  run: number;
  guarded: boolean;
}
const farFrom = (i: number, x: number, y: number): number => hypot(PLOTS[i].x - x, PLOTS[i].y - y);
/** Whether what whoever eats that cries there would get to a plot. */
const isWept = ({ plots }: Pick<Farm, 'plots'>, i: number, x: number, y: number, crop: CropKind): boolean =>
  plots[i].stage === Stage.Dry && !plots[i].frozen && farFrom(i, x, y) < (CROPS[crop].eaten.weeps?.reach ?? 0);
/** The dry plots that whoever cries there waters, the closest first. */
export function weptFrom(farm: Pick<Farm, 'plots'>, x: number, y: number, crop: CropKind): number[] {
  return [...farm.plots.keys()]
    .filter((i) => isWept(farm, i, x, y, crop))
    .toSorted((a, b) => farFrom(a, x, y) - farFrom(b, x, y))
    .slice(0, CROPS[crop].eaten.weeps?.waters);
}
/** Whether that unit would do something to them: nobody eats for nothing. */
export function canEat(farm: Pick<Farm, 'stock' | 'plots'>, x: number, y: number, crop: CropKind, who: Eater): boolean {
  const { heals, runs, guards } = CROPS[crop].eaten;
  if (farm.stock[crop] === 0) return false;
  if (heals) return who.hp < PLAYER.hp;
  if (runs) return who.run === 0;
  if (guards) return !who.guarded;
  // It is asked in each frame: no list is made.
  for (let i = 0; i < farm.plots.length; i++) if (isWept(farm, i, x, y, crop)) return true;
  return false;
}

/**
 * A single key: what it does depends on what is near. Null if it does nothing there. `thrower`: whoever can throw now, and
 * `eater`, eat.
 */
export function choreAt(
  farm: Farm,
  village: Village,
  x: number,
  y: number,
  crop: CropKind,
  thrower: Pick<PlayerStats, 'mouthReach'> | null = null,
  eater: Eater | null = null,
): Chore | null {
  if (farm.phase !== Phase.Playing) return null;
  const building = doorAt(farm, x, y);
  if (building !== null) {
    const wants = wanted(village, building, crop);
    if (wants === 'relic') return { deed: Deed.Give, crop, plot: -1, building, relic: village.relics[0] };
    return wants && farm.stock[crop] > 0 ? { deed: Deed.Give, crop, plot: -1, building } : null;
  }
  if (isAtMouth(x, y))
    return farm.stock[crop] > 0 && farm.food < BEAST.foodMax - 1 ? { deed: Deed.Feed, crop, plot: -1 } : null;
  const plot = nearestPlot(farm.plots, x, y);
  // What there is to do at a plot comes before what can be done from anywhere.
  if (plot < 0) {
    if (thrower && canThrow(farm, x, y, crop, thrower)) return { deed: Deed.Feed, crop, plot: -1, afar: true };
    return eater && canEat(farm, x, y, crop, eater) ? { deed: Deed.Eat, crop, plot: -1 } : null;
  }
  const there = farm.plots[plot];
  // Water comes first: under the ice nothing is planted, watered nor harvested.
  if (there.frozen) return { deed: Deed.Water, crop: there.crop, plot };
  if (there.stage === Stage.Empty) return { deed: Deed.Plant, crop, plot };
  return { deed: there.stage === Stage.Dry ? Deed.Water : Deed.Harvest, crop: there.crop, plot };
}

/** Units that a harvest gives to whoever has those statistics. */
export const unitsOf = (
  { stage, crop, wild }: { stage: number; crop: CropKind; wild: boolean },
  { restlessYield }: Pick<PlayerStats, 'restlessYield'>,
): number =>
  stage === Stage.Restless ? CROPS[crop].yield * restlessYield + (wild ? WILD.more : 0) : CROPS[crop].yield;

/** Whether a barrow that takes what there is at `plot` also takes, of the same bed, what there is at `i`. */
const isTaken = ({ plots }: Pick<Farm, 'plots'>, plot: number, i: number): boolean =>
  i !== plot && !plots[i].frozen && plots[i].stage >= Stage.Ripe;

/** Units that come out at once when whoever has those statistics harvests there, or 0 if there is nothing to harvest. */
export function unitsAt(
  farm: Pick<Farm, 'plots'>,
  plot: number,
  stats: Pick<PlayerStats, 'restlessYield' | 'barrow'>,
): number {
  const there = farm.plots[plot];
  if (!there || there.frozen || there.stage < Stage.Ripe) return 0;
  let units = unitsOf(there, stats);
  if (stats.barrow <= 1) return units;
  const bed = plot - (plot % BED_PLOTS);
  for (let i = bed; i < Math.min(bed + BED_PLOTS, farm.plots.length); i++)
    if (isTaken(farm, plot, i)) units += unitsOf(farm.plots[i], stats);
  return units;
}

/** Whether seasoning does something with it: it makes the beast run or heal more. What it cries over the farm stays the same. */
function isSpicy(crop: CropKind): boolean {
  const { haste = 0, heal = 0 } = CROPS[crop].effect ?? {};
  return haste + heal > 0;
}

/** What a unit feeds the beast, given by whoever has those statistics. */
export const foodOf = (crop: CropKind, { ration, spicyFood }: Pick<PlayerStats, 'ration' | 'spicyFood'>): number =>
  CROPS[crop].food * ration * (isSpicy(crop) ? spicyFood : 1);

/**
 * The plots that a chore changes: its own first. With a well, the water goes on to the dry ones next to it in its bed, or to
 * those under the ice. With a barrow, all that is ready in the bed comes out.
 */
export function reachOf(
  farm: Farm,
  { deed, plot }: Chore,
  { barrow }: Pick<PlayerStats, 'barrow'>,
  { spill }: Pick<ShellStats, 'spill'>,
): number[] {
  if (plot < 0) return [];
  const reach = [plot];
  const bed = plot - (plot % BED_PLOTS);
  if (deed === Deed.Harvest && barrow > 1)
    for (let i = bed; i < Math.min(bed + BED_PLOTS, farm.plots.length); i++) if (isTaken(farm, plot, i)) reach.push(i);
  if (deed !== Deed.Water) return reach;
  const { frozen } = farm.plots[plot];
  for (let i = Math.max(bed, plot - spill); i <= Math.min(bed + BED_PLOTS - 1, plot + spill); i++) {
    const near = farm.plots[i];
    if (i !== plot && near.frozen === frozen && (frozen || near.stage === Stage.Dry)) reach.push(i);
  }
  return reach;
}

/**
 * What a chore changes, on the server and in the client, which shows it without waiting. The statistics are those of
 * whoever does it, and those of the shell are the same for all. What a building gets, `handOver` says it. Returns where
 * each unit that did not fit in the store came from.
 */
export function doChore(farm: Farm, chore: Chore, stats: PlayerStats, shell: ShellStats): number[] {
  const { stock } = farm,
    { deed, crop, plot } = chore,
    there = farm.plots[plot];
  if (deed === Deed.Feed) {
    stock[crop]--;
    farm.food = Math.min(BEAST.foodMax, farm.food + foodOf(crop, stats));
    return [];
  }
  if (deed === Deed.Eat) {
    stock[crop]--;
    return [];
  }
  if (deed === Deed.Give) {
    if (chore.relic === undefined) stock[crop]--;
    return [];
  }
  if (deed === Deed.Harvest) {
    return reachOf(farm, chore, stats, shell).flatMap((i) => {
      const one = farm.plots[i],
        units = unitsOf(one, stats),
        kept = Math.min(units, roomIn(stock, shell.barn));
      stock[one.crop] += kept;
      one.stage = Stage.Empty;
      return Array<number>(units - kept).fill(i);
    });
  }
  if (deed === Deed.Plant) Object.assign(there, { stage: Stage.Dry, crop });
  else if (there.frozen) for (const i of reachOf(farm, chore, stats, shell)) farm.plots[i].frozen = false;
  else for (const i of reachOf(farm, chore, stats, shell)) farm.plots[i].stage = Stage.Growing;
  return [];
}

/**
 * The events of a chore that is about to be done, and where they happen: its own and, if an upgrade of whoever does it
 * makes it better, another one, so that everybody sees it. The client also makes them, for those it does not wait for.
 */
export function eventsOf(farm: Farm, chore: Chore, stats: PlayerStats, shell: ShellStats): GameEvent[] {
  const { deed, crop, plot } = chore;
  if (chore.building !== undefined) {
    const { x, y } = BUILDINGS[chore.building].at;
    return [{ type: chore.relic === undefined ? Ev.Give : Ev.Relic, x, y, a: chore.relic ?? crop, target: 0 }];
  }
  // Everybody sees it in what they do.
  if (deed === Deed.Eat) return [];
  const at = plot < 0 ? { x: MOUTH.x + 20, y: MOUTH.y } : PLOTS[plot];
  const event = (type: number): GameEvent => ({ type, ...at, a: crop, target: 0 });
  if (deed === Deed.Feed) {
    const events = [event(chore.afar ? Ev.Toss : Ev.Feed)];
    if (stats.ration > 1 && !chore.afar) events.push(event(Ev.Feast));
    if (stats.spice > 1 && isSpicy(crop)) events.push(event(Ev.Spice));
    return events;
  }
  if (deed === Deed.Plant) return [event(Ev.Plant)];
  // That of patience stays on the plant, and is seen there.
  if (deed === Deed.Water)
    return reachOf(farm, chore, stats, shell).map((i) =>
      i === plot ? event(Ev.Water) : { ...event(Ev.Spill), ...PLOTS[i], a: farm.plots[i].crop },
    );
  const reach = reachOf(farm, chore, stats, shell);
  const haul = stats.barrow > 1 ? [{ ...event(Ev.Haul), a: reach.length - 1 }] : [];
  const taken = reach.flatMap((i) => {
    const { stage, wild, crop: a } = farm.plots[i],
      one = { ...event(Ev.Harvest), ...PLOTS[i], a };
    const better = stage === Stage.Restless && (wild || stats.restlessYield > RESTLESS_MULT);
    return better ? [one, { ...one, type: Ev.Bounty }] : [one];
  });
  return [...taken, ...haul];
}

/** With a barrow, whoever has just pulled something out pushes it for a while. */
export function reap(m: Mover, { deed, crop }: Chore, { barrow }: Pick<PlayerStats, 'barrow'>): void {
  if (deed === Deed.Harvest && barrow > 1) Object.assign(m, { loadT: BARROW.ticks, load: crop });
}

/** Whether that chore only melts the ice of a plot. */
export const isIced = ({ plots }: Pick<Farm, 'plots'>, { plot }: Pick<Chore, 'plot'>): boolean =>
  plot >= 0 && plots[plot].frozen;

const NOTHING = { patience: 1, compost: false };

/**
 * How much a plant in that stage moves on in each tick: 1 is what the file of its crop says. The only place that knows
 * what makes them go faster or slower. What is added up is their own time and not that of the clock, so whatever changes
 * the pace, each one goes on from where it was. `plant`: if it is a certain one, what it has of its own.
 */
export function paceOf(
  w: Pick<World, 'biome' | 'content' | 'leg'>,
  stage: number,
  { patience, compost }: Pick<Plot, 'patience' | 'compost'> = NOTHING,
): number {
  // The Queen that comes back brings the forest with her: whichever the last biome is, the end of the journey is the same.
  const { grow, ripe } = BIOMES[w.leg === Leg.Return ? Biome.Forest : w.biome];
  if (stage === Stage.Growing) return ((w.content ? BEAST.contentGrowth : 1) * (compost ? COMPOST_GROWTH : 1)) / grow;
  // A content beast does not count here: what is already ripe must not go to waste earlier because of it.
  if (stage === Stage.Ripe) return 1 / ripe;
  // The warning that it is about to wake up lasts the same everywhere, and only patience makes it longer: it lasts as
  // long in each biome.
  return stage === Stage.Restless ? 1 / patience : 1;
}

/** The part of its growth from which a plant is seen as tall, and not as a sprout. */
export const TALL = 0.45;

/** Whether the heat of the lava would ripen it and wake it up. What is smaller only burns. */
export const isGrown = ({ stage, crop, t }: Pick<Plot, 'stage' | 'crop' | 't'>): boolean =>
  stage >= Stage.Ripe || (stage === Stage.Growing && t > CROPS[crop].grow * TALL);

/** Parcela sobre la que actuaría la tecla de interactuar, o -1. El cliente la usa para dar pistas. */
export function nearestPlot(plots: readonly { stage: number; frozen: boolean }[], x: number, y: number): number {
  let best = -1,
    bestD: number = PLAYER.interactRange;
  for (let i = 0; i < plots.length; i++) {
    // Lo que está creciendo no admite acciones: se busca la siguiente parcela.
    if (plots[i].stage === Stage.Growing && !plots[i].frozen) continue;
    const d = hypot(PLOTS[i].x - x, PLOTS[i].y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
