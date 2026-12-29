import { sec } from '../../config.ts';
import { launchFlight } from '../../movement.ts';
import type { PlayerStats } from '../../stats.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

export const CORN_SHOT = { pellets: 6, spread: 0.42, damage: 11, speed: 380, life: 15 } as const;

export const kernel: ShotDef = { predicted: true };

function volley({ mover, aim }: Shooter, _: unknown, { kernelDamage: damage }: PlayerStats): Volley {
  const { pellets, spread, speed, life } = CORN_SHOT;
  return Array.from({ length: pellets }, (_, i) => {
    const angle = aim + (i / (pellets - 1) - 0.5) * spread;
    return { kind: Shot.Kernel, damage, ...launchFlight({ angle, speed, life }, mover.x, mover.y) };
  });
}

export const corn: CropDef = {
  name: 'Maíz',
  weapon: 'Ráfaga',
  grow: sec(20),
  ripe: sec(17),
  restless: sec(6),
  yield: 3,
  food: 5,
  effect: null,
  start: 6,
  looted: true,
  awakened: Awakened.Corn,
  use(w, p, input) {
    for (const shot of volley(p, input, w.statsOf(p.id))) w.launch({ owner: p.id, ...shot });
  },
  volley,
};
