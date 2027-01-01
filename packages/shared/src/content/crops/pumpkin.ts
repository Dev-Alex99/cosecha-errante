import { DT, sec } from '../../config.ts';
import type { PlayerStats } from '../../stats.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';
import { hypot } from '../../hypot.ts';

export const BOMB = { range: 170, radius: 48, damage: 70, flight: 16 } as const;

export const bomb: ShotDef = { predicted: true, lands: true };
/** With a wick, it stays where it falls until that burns out. */
export const wickBomb: ShotDef = { predicted: true, lands: true };
export const wick: ShotDef = { predicted: false, lands: true };

/** It lands where the player aims, always after the same time. */
function volley(
  { mover: { x, y } }: Shooter,
  { ax, ay }: { ax: number; ay: number },
  { wick: leaves, bombDamage: damage, bombRadius: radius }: PlayerStats,
): Volley {
  const dx = ax - x,
    dy = ay - y,
    d = hypot(dx, dy) || 1;
  const v = Math.min(d, BOMB.range) / (BOMB.flight * DT);
  const { flight: life } = BOMB;
  const kind = leaves > 1 ? Shot.WickBomb : Shot.Bomb;
  return [{ kind, x, y, vx: (dx / d) * v, vy: (dy / d) * v, life, damage, hits: 1, radius, leaves }];
}

export const pumpkin: CropDef = {
  name: 'Calabaza',
  weapon: 'Bomba',
  reach: { range: BOMB.range, lands: true },
  grow: sec(32),
  ripe: sec(14),
  restless: sec(6),
  yield: 1,
  food: 15,
  effect: { heal: 4 },
  eaten: { guards: true },
  start: 1,
  looted: false,
  awakened: Awakened.Pumpkin,
  volley,
};
