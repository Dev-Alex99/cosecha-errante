import { BEAST, MOUTH, PLAYER, PLOTS, PLOTS_OPEN, RESTLESS_MULT, Stage, roomIn } from '../config.ts';
import { BIOMES, CROPS, type CropKind } from '../content/index.ts';
import { Deed, Ev, Phase, type GameEvent, type Player } from '../entities.ts';
import type { PlayerStats } from '../stats.ts';
import type { World } from '../world.ts';
import { feel } from './beast.ts';
import { hypot } from '../hypot.ts';

/** The farm as the server has it, or as the client sees it. */
export interface Farm {
  phase: number;
  food: number;
  stock: number[];
  plots: { stage: number; crop: CropKind }[];
}

/** What the interact key does in a place. `crop`: the one that is planted, given to the beast, watered or harvested. */
export interface Chore {
  deed: typeof Deed.Feed | typeof Deed.Plant | typeof Deed.Water | typeof Deed.Harvest;
  crop: CropKind;
  /** -1 at the mouth. */
  plot: number;
}

/** A single key: what it does depends on what is near. Null if it does nothing there. */
export function choreAt(farm: Farm, x: number, y: number, crop: CropKind): Chore | null {
  if (farm.phase !== Phase.Playing) return null;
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

/**
 * What a chore changes, on the server and in the client, which shows it without waiting. The statistics are those of
 * whoever does it. Returns the units that did not fit in the store.
 */
export function doChore(farm: Farm, { deed, crop, plot }: Chore, stats: PlayerStats): number {
  const { stock } = farm,
    there = farm.plots[plot];
  if (deed === Deed.Feed) {
    stock[crop]--;
    farm.food = Math.min(BEAST.foodMax, farm.food + foodOf(crop, stats));
    return 0;
  }
  if (deed === Deed.Harvest) {
    const units = unitsOf(there, stats);
    const kept = Math.min(units, roomIn(stock));
    stock[crop] += kept;
    there.stage = Stage.Empty;
    return units - kept;
  }
  there.stage = deed === Deed.Plant ? Stage.Dry : Stage.Growing;
  there.crop = crop;
  return 0;
}

/**
 * The events of a chore that is about to be done, and where they happen: its own and, if an upgrade of whoever does it
 * makes it better, another one, so that everybody sees it. The client also makes them, for those it does not wait for.
 */
export function eventsOf(farm: Farm, { deed, crop, plot }: Chore, stats: PlayerStats): GameEvent[] {
  const at = plot < 0 ? { x: MOUTH.x + 20, y: MOUTH.y } : PLOTS[plot];
  const event = (type: number): GameEvent => ({ type, ...at, a: crop, target: 0 });
  if (deed === Deed.Feed) return stats.ration > 1 ? [event(Ev.Feed), event(Ev.Feast)] : [event(Ev.Feed)];
  if (deed === Deed.Plant) return [event(Ev.Plant)];
  // That of patience stays on the plant, and is seen there.
  if (deed === Deed.Water) return [event(Ev.Water)];
  const better = farm.plots[plot].stage === Stage.Restless && stats.restlessYield > RESTLESS_MULT;
  return better ? [event(Ev.Harvest), event(Ev.Bounty)] : [event(Ev.Harvest)];
}

export function interact(w: World, p: Player): Chore | null {
  const chore = choreAt(w, p.mover.x, p.mover.y, p.crop);
  if (!chore) return null;
  p.interactCd = PLAYER.interactCooldown;
  const stats = w.statsOf(p.id);
  const events = eventsOf(w, chore, stats);
  const spilt = doChore(w, chore, stats);
  if (chore.deed === Deed.Feed) feel(w, chore.crop);
  if (chore.plot >= 0)
    Object.assign(w.plots[chore.plot], { t: 0, patience: chore.deed === Deed.Water ? stats.patience : 1 });
  for (let i = 0; i < spilt; i++) w.dropPickup(chore.crop, events[0].x, events[0].y);
  for (const { type, x, y, a } of events) w.emit(type, x, y, a);
  return chore;
}

/** One more player there than ever, more beds. Those of whoever leaves stay, with what grows in them. */
export function openPlots(w: World): void {
  const open = PLOTS_OPEN[Math.max(1, w.activePlayers()) - 1];
  while (w.plots.length < open) w.plots.push({ stage: Stage.Empty, crop: 0, t: 0, patience: 1 });
}

/**
 * How much a plant in that stage moves on in each tick: 1 is what the file of its crop says. The only place that knows
 * what makes them go faster or slower. What is added up is their own time and not that of the clock, so whatever changes
 * the pace, each one goes on from where it was. `patience`: that of the plant, if it is a certain one.
 */
export function paceOf(w: Pick<World, 'biome' | 'content'>, stage: number, patience = 1): number {
  const { grow, ripe } = BIOMES[w.biome];
  if (stage === Stage.Growing) return (w.content ? BEAST.contentGrowth : 1) / grow;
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
    plot.t += paceOf(w, plot.stage, plot.patience);
    const def = CROPS[plot.crop];
    if (plot.stage === Stage.Growing && plot.t >= def.grow) {
      plot.stage = Stage.Ripe;
      plot.t = 0;
    } else if (plot.stage === Stage.Ripe && plot.t >= def.ripe) {
      plot.stage = Stage.Restless;
      plot.t = 0;
    } else if (plot.stage === Stage.Restless && plot.t >= def.restless) {
      plot.stage = Stage.Empty;
      plot.t = 0;
      w.spawnEnemy(def.awakened, PLOTS[i].x, PLOTS[i].y, true);
      w.emit(Ev.Awaken, PLOTS[i].x, PLOTS[i].y, plot.crop);
    }
  }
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
