import { PLOTS, Stage, sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import type { Mind } from '../defs.ts';
import { EAT } from '../enemies/locust.ts';
import type { Parasite } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { attackLure, lureOf } from './lure.ts';
import { attackHeart, enter, moveTo, recover } from './moves.ts';

export const locustMind: Mind<StateOf<typeof Parasite.Locust>> = {
  /** It eats the nearest crop, and goes for the heart when there are none left. */
  think(w, e) {
    const lure = lureOf(w, e);
    if (lure) {
      if (e.state === 'eat') enter(e, 'walk');
      return attackLure(w, e, lure);
    }
    let best = -1,
      bestD = Infinity;
    for (let i = 0; i < w.plots.length; i++) {
      if (w.plots[i].stage === Stage.Empty || w.plots[i].frozen) continue;
      const dx = PLOTS[i].x - e.x,
        dy = PLOTS[i].y - e.y;
      if (Math.abs(dx) >= bestD || Math.abs(dy) >= bestD) continue;
      const d = hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) {
      // Someone took the last plant from its mouth: it finishes chewing before it leaves.
      if (e.state !== 'eat') attackHeart(w, e);
      else if (e.age >= EAT) {
        enter(e, 'walk');
        e.cooldown = sec(0.8);
      }
      return;
    }
    recover(e);
    const { x, y } = PLOTS[best],
      plot = w.plots[best];
    // It cannot see what it eats.
    if (e.crying > 0 && e.state === 'eat') enter(e, 'walk');
    if (bestD > 8) {
      if (e.state === 'eat' || e.state === 'warn') enter(e, 'walk');
      moveTo(w, e, x, y);
    } else if (e.state !== 'eat') {
      if (e.crying === 0) enter(e, 'eat');
    } else if (e.age >= EAT) {
      enter(e, 'walk');
      plot.stage = Stage.Empty;
      plot.t = 0;
      w.emit(Ev.Eaten, x, y, plot.crop);
    }
  },
};
