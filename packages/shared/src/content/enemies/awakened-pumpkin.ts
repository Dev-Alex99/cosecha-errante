import { sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { COMMON, enter, moveTo, strikeAround, threatenHeart } from './moves.ts';

export const SLAM_RADIUS = 46;
const WARNING = 24;

export const awakenedPumpkin: AwakenedDef<'walk' | 'raise' | 'slam'> = {
  family: 'awakened',
  name: 'Calabaza despierta',
  /** Like the blow of the others, but it warns for longer. */
  states: { walk: {}, raise: { ticks: WARNING }, slam: COMMON.strike },
  hp: 130,
  speed: 32,
  radius: 12,
  damage: 26,
  flies: false,
  crop: Crop.Pumpkin,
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
    const { p, d } = w.nearestPlayer(e.x, e.y);
    if (!p) threatenHeart(w, e, 'raise');
    else if (d < 34 && e.cooldown === 0) enter(e, 'raise');
    else moveTo(w, e, p.mover.x, p.mover.y);
  },
};
