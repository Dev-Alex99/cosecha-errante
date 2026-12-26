import { sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import type { CropDef, ShotBirth, ShotDef } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

export const CORN_SHOT = { pellets: 6, spread: 0.42, damage: 11, speed: 380, life: 15 } as const;

export const kernel: ShotDef = { predicted: true };

function volley(aim: number): ShotBirth[] {
  const { pellets, spread, damage, speed, life } = CORN_SHOT;
  return Array.from({ length: pellets }, (_, i) => ({
    kind: Shot.Kernel,
    angle: aim + (i / (pellets - 1) - 0.5) * spread,
    speed,
    life,
    damage,
  }));
}

export const corn: CropDef = {
  name: 'Maíz',
  weapon: 'Ráfaga',
  grow: sec(13),
  ripe: sec(14),
  restless: sec(6),
  yield: 3,
  food: 5,
  start: 6,
  looted: true,
  awakened: Awakened.Corn,
  use(w, p) {
    const { x, y } = p.mover;
    for (const shot of volley(p.aim)) w.shoot(shot, p.id, x, y);
    w.emit(Ev.Shoot, x, y, p.id);
  },
  volley,
};
