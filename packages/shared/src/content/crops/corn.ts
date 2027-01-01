import { DT, sec } from '../../config.ts';
import { launchFlight } from '../../movement.ts';
import type { PlayerStats } from '../../stats.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

/** Of its grains, the `core` ones in the middle are those that an upgrade takes through people. */
export const CORN_SHOT = { pellets: 6, spread: 0.42, damage: 11, hits: 1, core: 4, speed: 380, life: 15 } as const;
/** In a row, each grain goes slower than the one before it by that part: they leave together and stretch on their way. */
const LAGS = 0.035;

export const kernel: ShotDef = { predicted: true };
/** The same grain, when it goes through somebody: whoever sees it coming knows. */
export const hardKernel: ShotDef = { predicted: true, keeps: 0.25 };

/** That of whoever fires them in a row. */
export const rowKernel: ShotDef = { predicted: true, keeps: hardKernel.keeps };

function volley({ mover, aim }: Shooter, _: unknown, stats: PlayerStats): Volley {
  const { pellets, core, speed } = CORN_SHOT,
    { kernelHits, kernelDamage: damage, kernelSpread: spread, kernelLife: life } = stats;
  const isRow = spread < CORN_SHOT.spread;
  return Array.from({ length: pellets }, (_, i) => {
    const angle = aim + (i / (pellets - 1) - 0.5) * spread;
    const hits = Math.abs(i - (pellets - 1) / 2) < core / 2 ? kernelHits : 1,
      kind = isRow ? Shot.RowKernel : hits > 1 ? Shot.HardKernel : Shot.Kernel,
      pace = isRow ? speed * (1 - i * LAGS) : speed;
    return { kind, damage, hits, ...launchFlight({ angle, speed: pace, life }, mover.x, mover.y) };
  });
}

export const corn: CropDef = {
  name: 'Maíz',
  weapon: 'Ráfaga',
  reach: { range: CORN_SHOT.speed * CORN_SHOT.life * DT, lands: false },
  grow: sec(20),
  ripe: sec(17),
  restless: sec(6),
  yield: 3,
  food: 5,
  effect: null,
  eaten: { heals: 20 },
  start: 6,
  looted: true,
  awakened: Awakened.Corn,
  volley,
};
