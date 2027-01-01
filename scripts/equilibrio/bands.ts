import { Difficulty } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands or targets. */
export type Judged = Extract<StrategyName, 'adaptativa' | 'medio' | 'aLoMismo' | 'aguantaReina' | 'ignoraReina'>;
/**
 * Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. Null: it is
 * shown, and nothing says yet how much it should be.
 */
export type Band = readonly [min: number, max: number] | null;
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, Band>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'solo se juzga la primera etapa, con lo que daba el juego el 2026-12-31: no es un objetivo. ' +
  'El viaje entero se enseña sin juzgarlo hasta que cada etapa tenga su jefe';

/** The rest of the journey: it gets its bands when the volcano and the ice have a boss. */
const JOURNEY = {
  victorias: null,
  desdePueblo: null,
  etapa2: null,
  etapa3: null,
  vidaEtapa2: null,
  vidaEtapa3: null,
  segundos: null,
};

/**
 * Only the first stretch is judged. None of these is a target: they are what the game gave on 2026-12-31, in 300 games
 * with room around it, and only say that the balance has moved. Where it is easier it is hardly seen in `medio`, who
 * always gets out of the forest, and it is in `aLoMismo`, the beginners.
 *
 * The targets of the whole journey are in targets.ts.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 99%, and 100% in a team
    { etapa1: [94, 100], ...JOURNEY },
    { etapa1: [94, 100], ...JOURNEY },
    { etapa1: [94, 100], ...JOURNEY },
    { etapa1: [94, 100], ...JOURNEY },
  ],
  aLoMismo: [
    // Measured: 86%, 83%, 93%, 92%
    { etapa1: [79, 93], ...JOURNEY },
    { etapa1: [76, 90], ...JOURNEY },
    { etapa1: [86, 100], ...JOURNEY },
    { etapa1: [85, 99], ...JOURNEY },
  ],
};

/**
 * In the normal difficulty a team of `medio` always gets out of the forest, and what makes the game a little easier or
 * harder is not seen. Here it almost never does, so what tells is how: how long it lasts and what its corn does. Nothing is
 * a target. With three players one in seven goes on, so these are only judged in games that end there (`ofStretches`): the
 * margin is 0.15 times the spread of one game, in 1000 on 2026-12-31. With four, half of them do.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 272 s, 255, 2632, 141
    { segundos: [258, 286], bajas: [239, 271], porMaiz: [2410, 2850], prisa: [135, 147] },
    // Measured: 52%
    { etapa1: [45, 59], ...JOURNEY },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
