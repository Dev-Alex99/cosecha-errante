import { DT, sec } from '../../config.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';
import { hypot } from '../../hypot.ts';

export const BOMB = { range: 170, radius: 48, damage: 70, flight: 16 } as const;

export const bomb: ShotDef = { predicted: true, lands: true };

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
  volley,
};
