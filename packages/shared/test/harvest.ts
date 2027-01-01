import {
  BED_PLOTS,
  CROPS,
  DAY_TICKS,
  Leg,
  RESTLESS_MULT,
  Stage,
  paceOf,
  sec,
  type Player,
  type Plot,
  type World,
} from '../src/index.ts';
import { secondsOfFood, sum } from './larder.ts';
import type { Policy } from './strategies.ts';

/** With the store full, seconds before a restless plant wakes up at which it is harvested anyway. */
const LAST = 4;
/** Seconds of food that must be left over to wait for a ripe plant. */
const HOLD = 12;
/** The same for whoever gets more out of a restless plant, or if the plant gives more time. */
const HOLD_BETTER = 4;

/** What there is around that plant. */
interface Around {
  /** How many enemies are seen. */
  foes: number;
  /** Too many plants are waiting. */
  piling: boolean;
  /** The ground there is about to stop being theirs. */
  lost: boolean;
}

/**
 * Whether it pays to leave that restless plant, which the barrow would take with all that is ready in its bed: another one is
 * about to give twice as much, and there is time for both before this one wakes up.
 */
function waitsForTheBed(w: World, i: number): boolean {
  const { crop, t, patience } = w.plots[i],
    left = (CROPS[crop].restless - t) * patience - sec(LAST),
    bed = i - (i % BED_PLOTS);
  return w.plots
    .slice(bed, bed + BED_PLOTS)
    .some((near) => near.stage === Stage.Ripe && !near.frozen && restsIn(w, near) < left);
}
/** Ticks until a ripe plant is restless. */
const restsIn = (w: World, { crop, t }: Plot): number => (CROPS[crop].ripe - t) / paceOf(w, Stage.Ripe);

/** Whether to harvest that plant, ripe or restless, now. */
export function takes(
  w: World,
  p: Player,
  i: number,
  { harvest, leaves }: Policy,
  { foes, piling, lost }: Around,
): boolean {
  if (leaves && w.leg === Leg.LastNight) return false;
  // The lava is about to wake it up, or the frost to lock it in. Whoever has a fixed rule keeps it.
  if (lost && harvest === 'adapt') return w.room() > 0;
  const plot = w.plots[i],
    { stage, crop, t, patience } = plot;
  const restless = stage === Stage.Restless;
  if (harvest !== 'adapt') return restless ? harvest !== 'awaken' : harvest === 'ripe';
  const { yield: units, restless: lasts } = CROPS[crop];
  const { restlessYield, barrow } = w.statsOf(p.id);
  if (restless && barrow > 1 && waitsForTheBed(w, i)) return false;
  // With the store full a plant is one more shelf, until it is about to wake up.
  if (restless) return w.room() >= units || (lasts - t) * patience < sec(LAST);
  if (w.room() < units) return false;
  const wait = restsIn(w, plot),
    better = patience > 1 || plot.wild || restlessYield > RESTLESS_MULT,
    hold = sec(better ? HOLD_BETTER : HOLD);
  const dark = w.night ? foes > 2 * w.activePlayers() : DAY_TICKS - w.clock < wait + sec(5);
  const unarmed = w.night && sum(w.stock) < 3;
  return piling || dark || unarmed || secondsOfFood(w) * sec(1) < wait + hold;
}
