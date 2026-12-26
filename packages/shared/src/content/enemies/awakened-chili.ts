import { DT, sec } from '../../config.ts';
import type { AwakenedDef } from '../defs.ts';
import { Crop } from '../ids.ts';
import { attackHeart, moveTo, strikeAround, touching } from './moves.ts';

const CHARGE = { from: 95, speed: 250, ticks: 14, warning: 16 } as const;

export const awakenedChili: AwakenedDef = {
  family: 'awakened',
  name: 'Chile despierto',
  hp: 60,
  speed: 58,
  radius: 7,
  damage: 18,
  flies: false,
  crop: Crop.Chili,
  think(w, e) {
    const { radius } = awakenedChili;
    if (e.charge > 0) {
      e.charge--;
      e.x += e.dx * CHARGE.speed * DT;
      e.y += e.dy * CHARGE.speed * DT;
      strikeAround(w, e, touching(radius, 3), { radius: radius + 6, damage: 4 });
      if (e.charge === 0) e.cooldown = sec(1.4);
      return;
    }
    if (e.windup > 0) {
      if (--e.windup === 0) e.charge = CHARGE.ticks;
      return;
    }
    const { p, d } = w.nearestPlayer(e.x, e.y);
    if (!p) attackHeart(w, e);
    else if (d < CHARGE.from && e.cooldown === 0) {
      e.dx = (p.mover.x - e.x) / (d || 1);
      e.dy = (p.mover.y - e.y) / (d || 1);
      e.windup = CHARGE.warning;
    } else moveTo(w, e, p.mover.x, p.mover.y);
  },
};
