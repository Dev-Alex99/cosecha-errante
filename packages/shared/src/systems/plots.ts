import { BEAST, MOUTH, PLAYER, PLOTS, RESTLESS_MULT, Stage } from '../config.ts';
import { CROPS } from '../content/index.ts';
import { Ev, Phase, type Player } from '../entities.ts';
import type { World } from '../world.ts';

/** Una sola tecla: alimenta, planta, riega o cosecha según lo que tengas cerca. */
export function interact(w: World, p: Player): void {
  if (w.phase !== Phase.Playing) return;
  const { x, y } = p.mover;

  if (Math.hypot(x - MOUTH.x, y - MOUTH.y) < MOUTH.r) {
    if (w.stock[p.crop] > 0 && w.food < BEAST.foodMax - 1) {
      w.stock[p.crop]--;
      w.food = Math.min(BEAST.foodMax, w.food + CROPS[p.crop].food);
      p.interactCd = PLAYER.interactCooldown;
      w.emit(Ev.Feed, MOUTH.x + 20, MOUTH.y, p.crop);
    }
    return;
  }

  const best = nearestPlot(w.plots, x, y);
  if (best < 0) return;

  const plot = w.plots[best],
    pos = PLOTS[best];
  p.interactCd = PLAYER.interactCooldown;
  if (plot.stage === Stage.Empty) {
    plot.stage = Stage.Dry;
    plot.crop = p.crop;
    plot.t = 0;
    w.emit(Ev.Plant, pos.x, pos.y, plot.crop);
  } else if (plot.stage === Stage.Dry) {
    plot.stage = Stage.Growing;
    plot.t = 0;
    w.emit(Ev.Water, pos.x, pos.y, plot.crop);
  } else {
    const units = CROPS[plot.crop].yield * (plot.stage === Stage.Restless ? RESTLESS_MULT : 1);
    const kept = Math.min(units, w.room());
    w.stock[plot.crop] += kept;
    for (let i = kept; i < units; i++) w.dropPickup(plot.crop, pos.x, pos.y);
    w.emit(Ev.Harvest, pos.x, pos.y, plot.crop);
    plot.stage = Stage.Empty;
    plot.t = 0;
  }
}

export function stepPlots(w: World): void {
  for (let i = 0; i < w.plots.length; i++) {
    const plot = w.plots[i];
    if (plot.stage < Stage.Growing) continue;
    plot.t++;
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
  for (let i = 0; i < PLOTS.length; i++) {
    // Lo que está creciendo no admite acciones: se busca la siguiente parcela.
    if (plots[i].stage === Stage.Growing) continue;
    const d = Math.hypot(PLOTS[i].x - x, PLOTS[i].y - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}
