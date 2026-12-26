import { sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import { angleDiff } from '../../movement.ts';
import type { CropDef } from '../defs.ts';
import { Awakened } from '../ids.ts';

export const CHILI_CONE = { range: 80, halfAngle: 0.5, damage: 20, burnTicks: sec(2), burnPerSec: 9 } as const;

export const chili: CropDef = {
  name: 'Chile',
  weapon: 'Llamarada',
  grow: sec(26),
  ripe: sec(15),
  restless: sec(6),
  yield: 2,
  food: 5,
  start: 3,
  looted: true,
  awakened: Awakened.Chili,
  use(w, p) {
    const { x, y } = p.mover;
    w.emit(Ev.Flame, x, y, Math.round(((p.aim + Math.PI) / (Math.PI * 2)) * 255) & 255);
    for (const e of w.targets()) {
      const dx = e.x - x,
        dy = e.y - y,
        d = Math.hypot(dx, dy);
      const r = w.defOf(e).radius;
      if (d > CHILI_CONE.range + r) continue;
      if (d > r + 8 && Math.abs(angleDiff(Math.atan2(dy, dx), p.aim)) > CHILI_CONE.halfAngle) continue;
      e.burn = CHILI_CONE.burnTicks;
      w.hurtEnemy(e, CHILI_CONE.damage, dx, dy, 60, p.id);
    }
  },
};
