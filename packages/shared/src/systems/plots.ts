import {
  BEAST,
  BED_PLOTS,
  COMPOST_GROWTH,
  DOOR_REACH,
  MOUTH,
  PLAYER,
  PLOTS,
  PLOTS_OPEN,
  RESTLESS_MULT,
  Stage,
  roomIn,
} from '../config.ts';
import {
  BIOMES,
  BUILDINGS,
  CROPS,
  isBuilding,
  type BiomeId,
  type BuildingId,
  type CropKind,
} from '../content/index.ts';
import { Deed, Ev, Leg, Phase, type GameEvent, type Player, type Plot } from '../entities.ts';
import type { ShellStats } from '../shell.ts';
import type { PlayerStats } from '../stats.ts';
import { wanted, type Village } from '../village.ts';
import type { World } from '../world.ts';
import { feel } from './beast.ts';
import { hypot } from '../hypot.ts';

export const emptyPlot = (): Plot => ({ stage: Stage.Empty, crop: 0, t: 0, patience: 1, compost: false });

/** The farm as the server has it, or as the client sees it. */
export interface Farm {
  phase: number;
  leg: Leg;
  food: number;
  stock: number[];
  plots: { stage: number; crop: CropKind }[];
}

/** What the interact key does in a place. `crop`: the one that is planted, given to the beast, watered or harvested. */
export interface Chore {
  deed: typeof Deed.Feed | typeof Deed.Plant | typeof Deed.Water | typeof Deed.Harvest | typeof Deed.Give;
  crop: CropKind;
  /** -1 if it is not in a plot. */
  plot: number;
  /** Of the village, where something is handed over: the crop or, if there is one, that relic. */
  building?: BuildingId;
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

/** A single key: what it does depends on what is near. Null if it does nothing there. */
export function choreAt(farm: Farm, village: Village, x: number, y: number, crop: CropKind): Chore | null {
  if (farm.phase !== Phase.Playing) return null;
  const building = doorAt(farm, x, y);
  if (building !== null) {
    const wants = wanted(village, building, crop);
    if (wants === 'relic') return { deed: Deed.Give, crop, plot: -1, building, relic: village.relics[0] };
    return wants && farm.stock[crop] > 0 ? { deed: Deed.Give, crop, plot: -1, building } : null;
  }
  if (hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r)
    return farm.stock[crop] > 0 && farm.food < BEAST.foodMax - 1 ? { deed: Deed.Feed, crop, plot: -1 } : null;
  const plot = nearestPlot(farm.plots, x, y);
  if (plot < 0) return null;
  const there = farm.plots[plot];
  if (there.stage === Stage.Empty) return { deed: Deed.Plant, crop, plot };
  return { deed: there.stage === Stage.Dry ? Deed.Water : Deed.Harvest, crop: there.crop, plot };
}

/** Units that a harvest gives to whoever has those statistics. */
export const unitsOf = (
  { stage, crop }: { stage: number; crop: CropKind },
  { restlessYield }: Pick<PlayerStats, 'restlessYield'>,
): number => CROPS[crop].yield * (stage === Stage.Restless ? restlessYield : 1);
/** What a unit feeds the beast, given by whoever has those statistics. */
export const foodOf = (crop: CropKind, { ration }: Pick<PlayerStats, 'ration'>): number => CROPS[crop].food * ration;

/** The plots that a chore changes: its own first. With a well, the water goes on to the dry ones next to it in its bed. */
export function reachOf(farm: Farm, { deed, plot }: Chore, { spill }: Pick<ShellStats, 'spill'>): number[] {
  if (plot < 0) return [];
  const reach = [plot];
  if (deed !== Deed.Water) return reach;
  const bed = plot - (plot % BED_PLOTS);
  for (let i = Math.max(bed, plot - spill); i <= Math.min(bed + BED_PLOTS - 1, plot + spill); i++)
    if (i !== plot && farm.plots[i].stage === Stage.Dry) reach.push(i);
  return reach;
}

/**
 * What a chore changes, on the server and in the client, which shows it without waiting. The statistics are those of
 * whoever does it, and those of the shell are the same for all. What a building gets, `handOver` says it. Returns the units that did not fit in the store.
 */
export function doChore(farm: Farm, chore: Chore, stats: PlayerStats, shell: ShellStats): number {
  const { stock } = farm,
    { deed, crop, plot } = chore,
    there = farm.plots[plot];
  if (deed === Deed.Feed) {
    stock[crop]--;
    farm.food = Math.min(BEAST.foodMax, farm.food + foodOf(crop, stats));
    return 0;
  }
  if (deed === Deed.Give) {
    if (chore.relic === undefined) stock[crop]--;
    return 0;
  }
  if (deed === Deed.Harvest) {
    const units = unitsOf(there, stats);
    const kept = Math.min(units, roomIn(stock, shell.barn));
    stock[crop] += kept;
    there.stage = Stage.Empty;
    return units - kept;
  }
  if (deed === Deed.Plant) Object.assign(there, { stage: Stage.Dry, crop });
  else for (const i of reachOf(farm, chore, shell)) farm.plots[i].stage = Stage.Growing;
  return 0;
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
  const at = plot < 0 ? { x: MOUTH.x + 20, y: MOUTH.y } : PLOTS[plot];
  const event = (type: number): GameEvent => ({ type, ...at, a: crop, target: 0 });
  if (deed === Deed.Feed) return stats.ration > 1 ? [event(Ev.Feed), event(Ev.Feast)] : [event(Ev.Feed)];
  if (deed === Deed.Plant) return [event(Ev.Plant)];
  // That of patience stays on the plant, and is seen there.
  if (deed === Deed.Water)
    return reachOf(farm, chore, shell).map((i) =>
      i === plot ? event(Ev.Water) : { ...event(Ev.Spill), ...PLOTS[i], a: farm.plots[i].crop },
    );
  const better = farm.plots[plot].stage === Stage.Restless && stats.restlessYield > RESTLESS_MULT;
  return better ? [event(Ev.Harvest), event(Ev.Bounty)] : [event(Ev.Harvest)];
}

export function interact(w: World, p: Player): Chore | null {
  const chore = choreAt(w, w.village, p.mover.x, p.mover.y, p.crop);
  if (!chore) return null;
  p.interactCd = PLAYER.interactCooldown;
  const stats = w.statsOf(p.id);
  const shell = w.shell();
  const events = eventsOf(w, chore, stats, shell);
  const touched = reachOf(w, chore, shell);
  const spilt = doChore(w, chore, stats, shell);
  if (chore.deed === Deed.Feed) feel(w, chore.crop);
  for (const i of touched)
    Object.assign(w.plots[i], { t: 0, patience: chore.deed === Deed.Water ? stats.patience : 1 });
  if (chore.deed === Deed.Plant) {
    w.plots[chore.plot].compost = w.compost > 0;
    w.compost = Math.max(0, w.compost - 1);
  }
  for (let i = 0; i < spilt; i++) w.dropPickup(chore.crop, events[0].x, events[0].y);
  for (const { type, x, y, a } of events) w.emit(type, x, y, a);
  if (chore.building !== undefined) w.give(chore.building, chore.relic === undefined ? chore.crop : null);
  return chore;
}

/** One more player there than ever, more beds. Those of whoever leaves stay, with what grows in them. */
export function openPlots(w: World): void {
  const open = PLOTS_OPEN[Math.max(1, w.activePlayers()) - 1] + w.shell().beds * BED_PLOTS;
  while (w.plots.length < open) w.plots.push(emptyPlot());
}

const NOTHING = { patience: 1, compost: false };
/**
 * How much a plant in that stage moves on in each tick: 1 is what the file of its crop says. The only place that knows
 * what makes them go faster or slower. What is added up is their own time and not that of the clock, so whatever changes
 * the pace, each one goes on from where it was. `plant`: if it is a certain one, what it has of its own.
 */
export function paceOf(
  w: Pick<World, 'biome' | 'content'>,
  stage: number,
  { patience, compost }: Pick<Plot, 'patience' | 'compost'> = NOTHING,
): number {
  const { grow, ripe } = BIOMES[w.biome];
  if (stage === Stage.Growing) return ((w.content ? BEAST.contentGrowth : 1) * (compost ? COMPOST_GROWTH : 1)) / grow;
  // A content beast does not count here: what is already ripe must not go to waste earlier because of it.
  if (stage === Stage.Ripe) return 1 / ripe;
  // The warning that it is about to wake up lasts the same everywhere, and only patience makes it longer: it lasts as
  // long in each biome.
  return stage === Stage.Restless ? 1 / patience : 1;
}

export function stepPlots(w: World): void {
  openPlots(w);
  for (let i = 0; i < w.plots.length; i++) {
    const plot = w.plots[i];
    if (plot.stage < Stage.Growing) continue;
    plot.t += paceOf(w, plot.stage, plot);
    const def = CROPS[plot.crop];
    if (plot.stage === Stage.Growing && plot.t >= def.grow) {
      plot.stage = Stage.Ripe;
      plot.t = 0;
    } else if (plot.stage === Stage.Ripe && plot.t >= def.ripe) {
      plot.stage = Stage.Restless;
      plot.t = 0;
    } else if (plot.stage === Stage.Restless && plot.t >= def.restless) wakeUp(w, i);
  }
}

function wakeUp(w: World, i: number): void {
  const plot = w.plots[i],
    { x, y } = PLOTS[i];
  plot.stage = Stage.Empty;
  plot.t = 0;
  w.spawnEnemy(CROPS[plot.crop].awakened, x, y, true);
  w.emit(Ev.Awaken, x, y, plot.crop);
}

/** The part of its growth from which a plant is seen as tall, and not as a sprout. */
export const TALL = 0.45;
/** Whether the heat of the lava would ripen it and wake it up. What is smaller only burns. */
export const isGrown = ({ stage, crop, t }: Pick<Plot, 'stage' | 'crop' | 't'>): boolean =>
  stage >= Stage.Ripe || (stage === Stage.Growing && t > CROPS[crop].grow * TALL);

/** The lava gets to that plot. */
export function scald(w: World, i: number): void {
  if (isGrown(w.plots[i])) wakeUp(w, i);
  else Object.assign(w.plots[i], { stage: Stage.Empty, t: 0 });
}

/** Parcela sobre la que actuaría la tecla de interactuar, o -1. El cliente la usa para dar pistas. */
export function nearestPlot(plots: readonly { stage: number }[], x: number, y: number): number {
  let best = -1,
    bestD: number = PLAYER.interactRange;
  for (let i = 0; i < plots.length; i++) {
    // Lo que está creciendo no admite acciones: se busca la siguiente parcela.
    if (plots[i].stage === Stage.Growing) continue;
    const d = hypot(PLOTS[i].x - x, PLOTS[i].y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
