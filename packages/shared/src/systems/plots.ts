import { BED_PLOTS, LAST_NIGHT, PLAYER, PLOTS, PLOTS_OPEN, Stage, roomIn } from '../config.ts';
import { BUILDINGS, CROPS, WILD, type BuildingId, type CropKind } from '../content/index.ts';
import { Deed, Ev, Leg, type Player, type Plot } from '../entities.ts';
import { choreAt, doChore, eventsOf, isGrown, isIced, paceOf, reachOf, reap, weptFrom, type Chore } from '../farm.ts';
import { isVigil } from '../journey.ts';
import { LARDER, thawStore } from '../content/minds/hunger-ice.ts';
import { remember } from '../feats.ts';
import { hypot } from '../hypot.ts';
import { Grip } from '../movement.ts';
import { feel } from './beast.ts';
import { isSung, singersOf } from '../song.ts';
import { handOver, worksOf } from '../village.ts';
import type { World } from '../world.ts';

export const emptyPlot = (): Plot => ({
  stage: Stage.Empty,
  crop: 0,
  t: 0,
  patience: 1,
  compost: false,
  wild: false,
  frozen: false,
});

export function interact(w: World, p: Player): Chore | null {
  const stats = w.statsOf(p.id);
  const { x, y, run } = p.mover,
    fresh = p.grip === Grip.Fresh;
  const eater = fresh && stats.appetite > 0 ? { hp: p.hp, run, guarded: p.guarded } : null;
  const chore = choreAt(w, w.village, x, y, p.crop, fresh ? stats : null, eater);
  p.grip = Grip.Used;
  if (!chore) return null;
  p.interactCd = PLAYER.interactCooldown;
  const shell = { ...w.shell(), barn: roomIn(w.iced, w.shell().barn) };
  const events = eventsOf(w, chore, stats, shell);
  // What comes out from under the ice goes on as it was.
  const touched = isIced(w, chore) ? [] : reachOf(w, chore, stats, shell);
  note(w, p, chore, touched);
  const spilt = doChore(w, chore, stats, shell);
  reap(p.mover, chore, stats);
  if (chore.deed === Deed.Eat) eat(w, p, chore.crop);
  if (chore.deed === Deed.Feed) {
    feel(w, chore.crop, stats.spice);
    weep(w, chore.crop);
    thawStore(w, LARDER.warms);
  }
  const waters = chore.deed === Deed.Water;
  for (const i of touched)
    Object.assign(w.plots[i], { t: 0, patience: waters ? stats.patience : 1, wild: waters && stats.wild > 1 });
  if (chore.deed === Deed.Plant) {
    w.plots[chore.plot].compost = w.compost > 0;
    w.compost = Math.max(0, w.compost - 1);
  }
  for (const i of spilt) w.dropPickup(w.plots[i].crop, PLOTS[i].x, PLOTS[i].y);
  for (const { type, x, y, a } of events) w.emit(type, x, y, a, chore.afar ? p.id : 0);
  if (chore.building !== undefined) give(w, chore.building, chore.relic === undefined ? chore.crop : null);
  return chore;
}

/** What it does to them. The unit is already spent. */
function eat(w: World, p: Player, crop: CropKind): void {
  const { heals = 0, runs = 0, guards = false } = CROPS[crop].eaten;
  p.hp = Math.min(PLAYER.hp, p.hp + heals);
  p.mover.run = Math.max(p.mover.run, runs);
  p.guarded ||= guards;
  water(w, weptFrom(w, p.mover.x, p.mover.y, crop));
}

/** For the end of the journey, before it is done: what is under the ice is only brought out. */
function note(w: World, { id }: Player, chore: Chore, touched: readonly number[]): void {
  if (isIced(w, chore)) return;
  const pages = w.chronicle(),
    today = pages.today(w);
  switch (chore.deed) {
    case Deed.Harvest: {
      for (const i of touched) {
        const how = w.plots[i].stage === Stage.Restless ? 'saved' : 'harvested';
        today[how]++;
        pages.did(id, how);
      }
      return;
    }
    case Deed.Feed:
      today.fed++;
      return pages.did(id, 'fed');
    case Deed.Give:
      // A relic is of all of them.
      if (chore.relic !== undefined) return;
      today.given++;
      return pages.did(id, 'given');
    case Deed.Eat:
      return;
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
  const waits =
    w.leg === Leg.Village &&
    isVigil(
      w.leg,
      [...w.players.values()].map(({ mover: { x }, absent, downed }) => ({ x, absent, downed })),
    );
  const singers = singersOf(w);
  for (let i = 0; i < w.plots.length; i++) {
    const plot = w.plots[i];
    if (plot.stage < Stage.Growing || plot.frozen || (waits && plot.stage >= Stage.Ripe) || isSung(singers, i))
      continue;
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
  const e = w.spawnEnemy(CROPS[plot.crop].awakened, x, y, true)!;
  if (plot.wild) Object.assign(e, { thorns: true, hp: e.hp * WILD.life, maxHp: e.maxHp * WILD.life });
  w.emit(Ev.Awaken, x, y, plot.crop);
}

/** What the beast cries over the farm, if that crop makes it cry. */
function weep(w: World, crop: CropKind): void {
  const { waters = 0, grows = 0 } = CROPS[crop].effect?.weeps ?? {};
  if (grows === 0) return;
  const singers = singersOf(w);
  for (const [i, plot] of w.plots.entries())
    if (plot.stage === Stage.Growing && !plot.frozen && !isSung(singers, i)) plot.t += grows;
  const dry = OUTWARDS.filter((i) => w.plots[i]?.stage === Stage.Dry && !w.plots[i].frozen);
  water(w, dry.slice(0, waters));
}

/** With tears. */
function water(w: World, plots: readonly number[]): void {
  for (const i of plots) {
    Object.assign(w.plots[i], { stage: Stage.Growing, t: 0, patience: 1 });
    w.emit(Ev.Weep, PLOTS[i].x, PLOTS[i].y, w.plots[i].crop);
  }
}

/** From the closest to the heart to the furthest. */
const OUTWARDS = PLOTS.map((_, i) => i).toSorted(
  (a, b) => hypot(PLOTS[a].x, PLOTS[a].y) - hypot(PLOTS[b].x, PLOTS[b].y),
);

/**
 * The forest that the Queen brings with her: something grows in every plot, and what the boss before her did to the farm is
 * not what decides the end of the journey. The closest to the heart are ripe when she comes and the rest follow, so that
 * nobody has all of them about to wake up at once.
 */
export function sprout(w: World): void {
  let wait = LAST_NIGHT.sprouts;
  for (const i of OUTWARDS) {
    const plot = w.plots[i];
    if (!plot || plot.stage > Stage.Growing) continue;
    if (plot.stage === Stage.Empty)
      Object.assign(plot, emptyPlot(), { crop: w.seeds[Math.floor(w.random() * w.seeds.length)] });
    plot.t = Math.max(plot.stage === Stage.Growing ? plot.t : 0, CROPS[plot.crop].grow - wait);
    plot.stage = Stage.Growing;
    wait += LAST_NIGHT.follows / Math.max(1, w.activePlayers());
  }
}

/** The lava gets to that plot. */
export function scald(w: World, i: number): void {
  if (isGrown(w.plots[i])) wakeUp(w, i);
  else Object.assign(w.plots[i], { stage: Stage.Empty, t: 0 });
}

/** Somebody hands over a unit of that crop, or a relic if it is null. The unit is already spent. */
function give(w: World, id: BuildingId, crop: CropKind | null): void {
  const { level } = worksOf(w.village, id);
  w.village = handOver(w.village, id, crop);
  if (worksOf(w.village, id).level === level) return;
  w.village = remember(w.village, []);
  w.chronicle().built(w, id);
  const { x, y } = BUILDINGS[id].at;
  w.emit(Ev.Built, x, y, id);
}
