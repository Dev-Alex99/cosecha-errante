import { Difficulty } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/**
 * Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. Null: it is
 * shown, and nothing says yet how much it should be.
 */
export type Band = readonly [min: number, max: number] | null;
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, Band>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'solo se juzga la primera etapa: medio con 1 jugador en la normal, el objetivo (60-75%), y el resto, lo que daba el juego el 2026-12-31. ' +
  'El viaje entero se enseña sin juzgarlo hasta que cada etapa tenga su jefe';

/** The rest of the journey: it gets its bands when the volcano and the ice have a boss. */
const JOURNEY = { victorias: null, etapa2: null, etapa3: null, vidaEtapa2: null, vidaEtapa3: null, segundos: null };

/**
 * Only the first stretch is judged. One figure is the DESIGN TARGET: who plays alone without a plan gets over it from 60 to
 * 75% of the times (docs/DISENO.md). The others are what the game gave on 2026-12-31, in at least 100 games with room
 * around it, and only say that the balance has moved: also those of `aLoMismo`, the beginners, whose own plants beat them
 * (issue #130).
 *
 * The targets of the whole journey, once there are three bosses (issue #160): `medio` wins it 25 to 40% alone and 45 to 65%
 * in a team, and `adaptativa` 90% or more, and from 45 to 75% in the hard difficulty.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 68%
    { etapa1: [60, 75], ...JOURNEY },
    // Measured in a team: 100%
    { etapa1: [94, 100], ...JOURNEY },
    { etapa1: [94, 100], ...JOURNEY },
    { etapa1: [94, 100], ...JOURNEY },
  ],
  aLoMismo: [
    // Measured: 94%, 53%, 75%, 48%
    { etapa1: [87, 100], ...JOURNEY },
    { etapa1: [46, 60], ...JOURNEY },
    { etapa1: [68, 82], ...JOURNEY },
    { etapa1: [41, 55], ...JOURNEY },
  ],
};

/**
 * In the normal difficulty a team of `medio` always gets out of the forest, and what makes the game a little easier or
 * harder is not seen. Here it almost never does, so what tells is how: how long it lasts and what its corn does. Nothing is
 * a target. With three players only one in a hundred goes on, and all their figures are of the first stretch: the margin is
 * 0.15 times the spread of one game, in 1000 on 2026-12-31. With four, the others are of more than one.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 250 s, 236, 2195, 152
    { segundos: [237, 263], bajas: [219, 253], porMaiz: [2010, 2380], prisa: [146, 158] },
    // Measured: 21%
    { etapa1: [14, 28], ...JOURNEY },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
