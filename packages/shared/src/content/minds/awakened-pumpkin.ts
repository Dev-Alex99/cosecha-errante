import { sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import type { Mind } from '../defs.ts';
import { SLAM_RADIUS, WARNING } from '../enemies/awakened-pumpkin.ts';
import { COMMON } from '../enemies/states.ts';
import type { Awakened } from '../ids.ts';
import type { StateOf } from '../index.ts';
import { enter, goLoose, moveTo, preyOf, strikeAround } from './moves.ts';

export const awakenedPumpkinMind: Mind<StateOf<typeof Awakened.Pumpkin>> = {
  think(w, e) {
    if (e.state === 'raise') {
      if (e.age < WARNING) return;
      enter(e, 'slam');
      w.emit(Ev.Slam, e.x, e.y, 0);
      strikeAround(w, e, SLAM_RADIUS, { radius: SLAM_RADIUS, damage: 40 });
      e.cooldown = sec(1.6);
      return;
    }
    if (e.state === 'slam' && e.age >= COMMON.strike.ticks) enter(e, 'walk');
    const prey = preyOf(w, e);
    if (goLoose(w, e, prey) || !prey) return;
    const { x, y, d } = prey;
    if (d < 34 && e.cooldown === 0) enter(e, 'raise');
    else moveTo(w, e, x, y);
  },
};
