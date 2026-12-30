import { DT, sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';
import { hypot } from '../../hypot.ts';

export const BOMB = { range: 170, radius: 48, damage: 70, flight: 16 } as const;

export const bomb: ShotDef = {
  predicted: true,
  land(w, s) {
    const { bombRadius } = w.statsOf(s.owner);
    w.emit(Ev.Boom, s.x, s.y, Math.round(bombRadius - BOMB.radius));
    for (const e of w.targets()) {
      const dx = e.x - s.x,
        dy = e.y - s.y;
      if (hypot(dx, dy) < bombRadius + w.defOf(e).radius) w.hurtEnemy(e, s.damage, dx, dy, 220, s.owner);
    }
  },
};

/** It lands where the player aims, always after the same time. */
function volley({ mover: { x, y } }: Shooter, { ax, ay }: { ax: number; ay: number }): Volley {
  const dx = ax - x,
    dy = ay - y,
    d = hypot(dx, dy) || 1;
  const v = Math.min(d, BOMB.range) / (BOMB.flight * DT);
  const { flight: life, damage } = BOMB;
  return [{ kind: Shot.Bomb, x, y, vx: (dx / d) * v, vy: (dy / d) * v, life, damage, hits: 1 }];
}

export const pumpkin: CropDef = {
  name: 'Calabaza',
  weapon: 'Bomba',
  grow: sec(32),
  ripe: sec(14),
  restless: sec(6),
  yield: 1,
  food: 15,
  effect: { heal: 4 },
  start: 1,
  looted: false,
  awakened: Awakened.Pumpkin,
  use(w, p, input) {
    for (const shot of volley(p, input)) w.launch({ owner: p.id, ...shot });
  },
  volley,
};
