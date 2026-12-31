import { BED_PLOTS, PLAYER, PLOTS, PLOTS_OPEN, Stage, roomIn } from '../config.ts';
import { CROPS } from '../content/index.ts';
import { Deed, Ev, type Player, type Plot } from '../entities.ts';
import { choreAt, doChore, eventsOf, isGrown, isIced, paceOf, reachOf, type Chore } from '../farm.ts';
import { LARDER, thawStore } from '../content/minds/hunger-ice.ts';
import { feel } from './beast.ts';
import type { World } from '../world.ts';

export const emptyPlot = (): Plot => ({
  stage: Stage.Empty,
  crop: 0,
  t: 0,
  patience: 1,
  compost: false,
  frozen: false,
});

export function interact(w: World, p: Player): Chore | null {
  const chore = choreAt(w, w.village, p.mover.x, p.mover.y, p.crop);
  if (!chore) return null;
  p.interactCd = PLAYER.interactCooldown;
  const stats = w.statsOf(p.id);
  const shell = { ...w.shell(), barn: roomIn(w.iced, w.shell().barn) };
  const events = eventsOf(w, chore, stats, shell);
  // What comes out from under the ice goes on as it was.
  const touched = isIced(w, chore) ? [] : reachOf(w, chore, shell);
  note(w, p, chore);
  const spilt = doChore(w, chore, stats, shell);
  if (chore.deed === Deed.Feed) {
    feel(w, chore.crop);
    thawStore(w, LARDER.warms);
  }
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

/** For the end of the journey, before it is done: what is under the ice is only brought out. */
function note(w: World, { id }: Player, chore: Chore): void {
  if (isIced(w, chore)) return;
  const pages = w.chronicle(),
    today = pages.today(w);
  switch (chore.deed) {
    case Deed.Harvest: {
      const isLate = w.plots[chore.plot].stage === Stage.Restless;
      today[isLate ? 'saved' : 'harvested']++;
      return pages.did(id, isLate ? 'saved' : 'harvested');
    }
    case Deed.Feed:
      today.fed++;
      return pages.did(id, 'fed');
    case Deed.Give:
      // A relic is of all of them.
      if (chore.relic !== undefined) return;
      today.given++;
      return pages.did(id, 'given');
    case Deed.Plant:
      return pages.did(id, 'planted');
    case Deed.Water:
      return pages.did(id, 'watered');
    default:
      chore.deed satisfies never;
  }
}

/** One more player there than ever, more beds. Those of whoever leaves stay, with what grows in them. */
export function openPlots(w: World): void {
  const open = PLOTS_OPEN[Math.max(1, w.activePlayers()) - 1] + w.shell().beds * BED_PLOTS;
  while (w.plots.length < open) w.plots.push(emptyPlot());
}

export function stepPlots(w: World): void {
  openPlots(w);
  for (let i = 0; i < w.plots.length; i++) {
    const plot = w.plots[i];
    if (plot.stage < Stage.Growing || plot.frozen) continue;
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
  w.chronicle().today(w).awakened++;
  w.spawnEnemy(CROPS[plot.crop].awakened, x, y, true);
  w.emit(Ev.Awaken, x, y, plot.crop);
}

/** The lava gets to that plot. */
export function scald(w: World, i: number): void {
  if (isGrown(w.plots[i])) wakeUp(w, i);
  else Object.assign(w.plots[i], { stage: Stage.Empty, t: 0 });
}
