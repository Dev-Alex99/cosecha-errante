import { Difficulty } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, readonly [min: number, max: number]>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'etapa1 de medio con 1 jugador en la normal, el objetivo (60-75%); lo demás, lo que daba el juego el 2026-12-31, con tres etapas';

/**
 * Only one is the DESIGN TARGET: who plays alone without a plan gets over the first stretch from 60 to 75% of the times
 * (docs/DISENO.md). The rest is what the game gave on 2026-12-31, the mean of 600 games with room around it, and only says
 * that the balance has moved: also how many of those get to the end of the journey, and the bands of `aLoMismo`, the
 * beginners, whose own plants beat them (issue #130). In a team they never get over the last stretch: what tells is how
 * many leave the forest. A metric without a band is shown but not judged.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 68%, 33%, 637 s, 54, 95, 12.7, 0.1
    {
      etapa1: [60, 75],
      victorias: [26, 40],
      segundos: [594, 680],
      vidaBestia: [41, 67],
      bajas: [86, 104],
      despertadas: [11, 14.4],
      caidas: [0, 0.4],
    },
    // Measured: 89%, 935 s, 188, 520, 42.3, 0.4
    {
      victorias: [82, 96],
      segundos: [925, 945],
      vidaBestia: [176, 200],
      bajas: [505, 535],
      despertadas: [39.5, 45.1],
      caidas: [0, 0.8],
    },
    // Measured: 90%, 936 s, 203, 738, 26, 0.8
    {
      victorias: [83, 97],
      segundos: [926, 946],
      vidaBestia: [191, 215],
      bajas: [720, 756],
      despertadas: [24, 28],
      caidas: [0.4, 1.2],
    },
    // Measured: 90%, 932 s, 195, 1026, 25.7, 2.1
    {
      victorias: [83, 97],
      segundos: [922, 942],
      vidaBestia: [182, 208],
      bajas: [1000, 1052],
      despertadas: [23.7, 27.7],
      caidas: [1.4, 2.8],
    },
  ],
  aLoMismo: [
    // Measured: 61%, 821 s, 30.7, 146
    { victorias: [54, 68], segundos: [790, 852], despertadas: [28.7, 32.7], bajas: [138, 154] },
    // Measured: 53%, 408 s, 27.7, 130
    { etapa1: [46, 60], segundos: [371, 445], despertadas: [24.5, 30.9], bajas: [113, 147] },
    // Measured: 75%, 519 s, 39.7, 241
    { etapa1: [68, 82], segundos: [488, 550], despertadas: [36.5, 42.9], bajas: [220, 262] },
    // Measured: 48%, 460 s, 37.7, 277
    { etapa1: [41, 55], segundos: [428, 492], despertadas: [34.5, 40.9], bajas: [249, 305] },
  ],
};

/**
 * In the normal difficulty a team of `medio` almost always wins, and what makes the game a little easier or harder is not
 * seen. Here it almost always loses, so what tells is how: how long it lasts, how much it gives the beast and what its corn
 * does. Nothing is a target. The margin is 0.15 times the spread of one game, measured in 1000 on 2026-12-31.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 250 s, 236, 2195, 152. It wins none.
    { segundos: [237, 263], bajas: [219, 253], porMaiz: [2010, 2380], prisa: [146, 158] },
    // Measured: 406 s, 540, 6558, 215, 1766. It wins 3%: a band for that would also take a team that never wins.
    {
      segundos: [376, 436],
      bajas: [486, 594],
      porMaiz: [5855, 7261],
      prisa: [199, 231],
      comidaDada: [1623, 1909],
    },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
