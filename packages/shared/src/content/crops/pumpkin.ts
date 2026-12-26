import { DT, sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import type { CropDef, ShotDef } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

export const BOMB = { range: 170, radius: 48, damage: 70, flight: 16 } as const;

export const bomb: ShotDef = {
  predicted: false,
  land(w, s) {
    w.emit(Ev.Boom, s.x, s.y, 0);
    for (const e of w.targets()) {
      const dx = e.x - s.x,
        dy = e.y - s.y;
      if (Math.hypot(dx, dy) < BOMB.radius + w.defOf(e).radius) w.hurtEnemy(e, s.damage, dx, dy, 220, s.owner);
    }
  },
};

export const pumpkin: CropDef = {
  name: 'Calabaza',
  weapon: 'Bomba',
  grow: sec(24),
  ripe: sec(11),
  restless: sec(6),
  yield: 1,
  food: 17,
  start: 1,
  looted: false,
  awakened: Awakened.Pumpkin,
  use(w, p, input) {
    const { x, y } = p.mover;
    const dx = input.ax - x,
      dy = input.ay - y,
      d = Math.hypot(dx, dy) || 1;
    // It lands where the player aims, always after the same time.
    const v = Math.min(d, BOMB.range) / (BOMB.flight * DT);
    const { flight: life, damage } = BOMB;
    w.launch({ kind: Shot.Bomb, owner: p.id, x, y, vx: (dx / d) * v, vy: (dy / d) * v, life, damage });
  },
};
