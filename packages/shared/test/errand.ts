import {
  BUILDINGS,
  Building,
  CROPS,
  Crop,
  DAY_TICKS,
  Leg,
  STOP,
  Stage,
  hunger,
  paceOf,
  sec,
  wanted,
  worksOf,
  type BuildingId,
  USUAL_SEEDS,
  type Player,
  type CropKind,
  type Seeds,
  type Village,
  type World,
} from '../src/index.ts';
import { nearest } from './ground.ts';
import { storedFood, sum } from './larder.ts';
import type { Policy } from './strategies.ts';

/** Food that it wants the beast to have when they set off from the village. */
const FULL = 92;
/** Seconds that whoever hands something over takes to go and come back. */
const ERRAND = 8;

/**
 * Units of the store that nobody will miss at the village: when the day ends, with what has ripened by then, the beast has
 * eaten and the store is full. Less than 0 if there will not be enough.
 */
function spare(w: World): number {
  const left = DAY_TICKS - w.clock;
  const ripens = sum(
    w.plots.map(({ stage, crop, t }) => {
      const { grow, yield: units } = CROPS[crop];
      if (stage >= Stage.Ripe) return units;
      return stage === Stage.Growing && (grow - t) / paceOf(w, stage) < left - sec(ERRAND) ? units : 0;
    }),
  );
  const units = sum(w.stock);
  const each = units > 0 ? storedFood(w) / units : 1;
  const eats = Math.max(0, FULL - w.food + (hunger(w.activePlayers()) * left) / sec(1));
  return units + ripens - eats / each - w.shell().barn;
}

/**
 * Which one they work on: of those that they can still take something to, the one with fewest levels, and of those the
 * granary.
 */
export function nextWork(village: Village, seeds: Seeds = USUAL_SEEDS): BuildingId {
  let best: BuildingId = Building.Granary,
    fewest = Infinity;
  for (const id of Object.values(Building)) {
    const { level } = worksOf(village, id);
    if (level >= BUILDINGS[id].levels.length || level >= fewest) continue;
    if (!seeds.some((crop) => wanted(village, id, crop))) continue;
    best = id;
    fewest = level;
  }
  return best;
}

/** What it takes to a building now: of what it still needs, what there is most of. Null if there is nothing to take. */
function parcel(w: World, id: BuildingId): CropKind | null {
  const has = CROPS.map((_, crop) => (wanted(w.village, id, crop as CropKind) === 'crop' ? w.stock[crop] : 0));
  const most = Math.max(...has);
  return most > 0 ? (has.indexOf(most) as CropKind) : null;
}

/** Tick of the day of the village at which whoever stays there until the end has left the farm planted. */
const LEAVES = STOP.arrives + sec(18);
export const isLingering = (w: World, { lingers }: Policy): boolean =>
  lingers && w.leg === Leg.Village && w.clock >= LEAVES;

/** Units to spare with which somebody goes to the village. */
const PARCEL = 3;

/** One of the team goes to the village, when there is enough to make it worth it, and hands over all there is to spare. */
export class Errand {
  static door(w: World): { x: number; y: number } {
    return BUILDINGS[nextWork(w.village, w.seeds)].at;
  }

  private isOn = false;

  /** What that player takes there now, or null if they do not go: only whoever is closest to the door sets off. */
  takes(w: World, village: Policy['village'], p: Player): CropKind | null {
    if (w.leg !== Leg.Village || village === 'never') return null;
    const id = nextWork(w.village, w.seeds),
      crop = parcel(w, id),
      extra = village === 'all' ? sum(w.stock) : spare(w),
      isClosest = nearest(w, BUILDINGS[id].at) === p;
    if (crop === null || extra < 1) this.isOn = false;
    else if (extra >= PARCEL && isClosest) this.isOn = true;
    if (this.isOn) return crop;
    return isClosest && wanted(w.village, id, Crop.Corn) === 'relic' ? (crop ?? Crop.Corn) : null;
  }
}
