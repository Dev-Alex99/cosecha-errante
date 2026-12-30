import { sec } from '../../config.ts';
import { launchFlight } from '../../movement.ts';
import type { PlayerStats } from '../../stats.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

/** Of its grains, the `core` ones in the middle are those that an upgrade takes through people. */
export const CORN_SHOT = { pellets: 6, spread: 0.42, damage: 11, hits: 1, core: 4, speed: 380, life: 15 } as const;

export const kernel: ShotDef = { predicted: true };
/** The same grain, when it goes through somebody: whoever sees it coming knows. */
export const hardKernel: ShotDef = { predicted: true, keeps: 0.25 };

function volley({ mover, aim }: Shooter, _: unknown, { kernelHits }: PlayerStats): Volley {
  const { pellets, spread, damage, core, speed, life } = CORN_SHOT;
  return Array.from({ length: pellets }, (_, i) => {
    const angle = aim + (i / (pellets - 1) - 0.5) * spread;
    const hits = Math.abs(i - (pellets - 1) / 2) < core / 2 ? kernelHits : 1,
      kind = hits > 1 ? Shot.HardKernel : Shot.Kernel;
    return { kind, damage, hits, ...launchFlight({ angle, speed, life }, mover.x, mover.y) };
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
