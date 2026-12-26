import { PLOTS, Stage, sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import type { ParasiteDef } from '../defs.ts';
import { attackHeart, moveTo } from './moves.ts';

export const locust: ParasiteDef = {
  family: 'parasite',
  name: 'Langosta',
  hp: 20,
  speed: 70,
  radius: 6,
  damage: 6,
  flies: false,
  cost: 1.5,
  arrives: { day: 1, over: 0.5 },
  /** It eats the nearest crop, and goes for the heart when there are none left. */
  think(w, e) {
    let best = -1,
      bestD = Infinity;
    for (let i = 0; i < PLOTS.length; i++) {
      if (w.plots[i].stage === Stage.Empty) continue;
      const d = Math.hypot(PLOTS[i].x - e.x, PLOTS[i].y - e.y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) {
      attackHeart(w, e);
      return;
    }
    const { x, y } = PLOTS[best],
      plot = w.plots[best];
    if (bestD > 8) {
      e.windup = 0;
      moveTo(w, e, x, y);
    } else if (e.windup === 0) e.windup = sec(1.6);
    else if (--e.windup === 0) {
      plot.stage = Stage.Empty;
      plot.t = 0;
      w.emit(Ev.Eaten, x, y, plot.crop);
    }
  },
};
