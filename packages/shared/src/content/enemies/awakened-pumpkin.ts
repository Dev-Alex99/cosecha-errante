import { sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { attackHeart, moveTo, strikeAround } from './moves.ts';

export const SLAM_RADIUS = 46;

export const awakenedPumpkin: AwakenedDef = {
  family: 'awakened',
  name: 'Calabaza despierta',
  hp: 130,
  speed: 32,
  radius: 12,
  damage: 26,
  flies: false,
  crop: Crop.Pumpkin,
  think(w, e) {
    if (e.windup > 0) {
      if (--e.windup > 0) return;
      w.emit(Ev.Slam, e.x, e.y, 0);
      strikeAround(w, e, SLAM_RADIUS, { radius: SLAM_RADIUS, damage: 40 });
      e.cooldown = sec(1.6);
      return;
    }
    const { p, d } = w.nearestPlayer(e.x, e.y);
    if (!p) attackHeart(w, e);
    else if (d < 34 && e.cooldown === 0) e.windup = 24;
    else moveTo(w, e, p.mover.x, p.mover.y);
  },
};
