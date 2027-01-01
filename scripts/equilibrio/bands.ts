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
  'solo se juzga la primera etapa, con lo que daba el juego el 2027-01-01: no es un objetivo. ' +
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
 * Only the first stretch is judged. None of these is a target: they are what the game gave on 2027-01-01, in 300 games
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
    // Measured: 89%, 85%, 94%, 93%
    { etapa1: [82, 96], ...JOURNEY },
    { etapa1: [78, 92], ...JOURNEY },
    { etapa1: [87, 100], ...JOURNEY },
    { etapa1: [86, 100], ...JOURNEY },
  ],
};

/**
 * In the normal difficulty a team of `medio` always gets out of the forest, and what makes the game a little easier or
 * harder is not seen. Here it almost never does, so what tells is how: how long it lasts and what its corn does. Nothing is
 * a target. With three players one in seven goes on, so these are only judged in games that end there (`ofStretches`): the
 * margin is 0.15 times the spread of one game, in 1000 on 2027-01-01. With four, half of them do.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 275 s, 259, 2634, 141
    { segundos: [261, 289], bajas: [243, 275], porMaiz: [2414, 2854], prisa: [135, 147] },
    // Measured: 49%
    { etapa1: [42, 56], ...JOURNEY },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
