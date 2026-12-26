import { sec } from '../../config.ts';
import { Ev } from '../../entities.ts';
import { launchFlight } from '../../movement.ts';
import type { CropDef, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

export const CORN_SHOT = { pellets: 6, spread: 0.42, damage: 11, speed: 380, life: 15 } as const;

export const kernel: ShotDef = { predicted: true };

function volley({ x, y, aim }: { x: number; y: number; aim: number }): Volley {
  const { pellets, spread, damage, speed, life } = CORN_SHOT;
  return Array.from({ length: pellets }, (_, i) => {
    const angle = aim + (i / (pellets - 1) - 0.5) * spread;
    return { kind: Shot.Kernel, damage, ...launchFlight({ angle, speed, life }, x, y) };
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
  start: 6,
  looted: true,
  awakened: Awakened.Corn,
  use(w, p) {
    const { x, y } = p.mover;
    for (const shot of volley({ x, y, aim: p.aim })) w.launch({ owner: p.id, ...shot });
    w.emit(Ev.Shoot, x, y, p.id);
  },
  volley,
};
