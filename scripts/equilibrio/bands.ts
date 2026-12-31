import { Difficulty } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, readonly [min: number, max: number]>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'victorias de medio con 1 jugador en la normal, el objetivo (60-75%); lo demás, lo que daba el juego el 2026-12-30, con la Reina del nido';

/**
 * Only one is the DESIGN TARGET: who plays alone without a plan wins from 60 to 75% of the times (docs/DISENO.md). A bigger
 * team gets as many enemies for each one and shares out the bites, so it wins more, and nobody has to bring that down. The
 * rest is what the game gave on 2026-12-30, the mean of 600 games with room around it, and only says that the balance has
 * moved: also those of `aLoMismo`, the beginners, whose own plants beat them (issue #130). What is built on the shell (issue #111) helped
 * them most when they were four: from 48% to 58%, before the Queen. A metric without a band is shown
 * but not judged.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 64%, 399 s, 91, 47, 5.5, 0.03
    {
      victorias: [60, 75],
      segundos: [383, 413],
      vidaBestia: [75, 107],
      bajas: [40, 54],
      despertadas: [3.8, 7.2],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 416 s, 235, 114, 19.2, 0
    {
      victorias: [94, 100],
      segundos: [406, 426],
      vidaBestia: [217, 240],
      bajas: [101, 127],
      despertadas: [16.4, 22],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 414 s, 237, 160, 12.5, 0
    {
      victorias: [94, 100],
      segundos: [404, 424],
      vidaBestia: [219, 240],
      bajas: [143, 177],
      despertadas: [10.5, 14.5],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 412 s, 238, 209, 11.7, 0
    {
      victorias: [94, 100],
      segundos: [402, 422],
      vidaBestia: [220, 240],
      bajas: [187, 231],
      despertadas: [9.8, 13.6],
      caidas: [0, 0.4],
    },
  ],
  aLoMismo: [
    // Measured: 86%, 411 s, 12.4, 57. Before the shell, without the help of a content beast it was 51%, but with `contentGrowth` at 1.005 or
    // at 0.96 it is more than 80% too: the times of this bot and of the plants fall in step, and every seed has the same.
    { victorias: [79, 93], segundos: [399, 423], despertadas: [10.5, 14.3], bajas: [49, 65] },
    // Measured: 45%, 318 s, 20.8, 81
    { victorias: [38, 52], segundos: [298, 338], despertadas: [18.6, 23], bajas: [72, 90] },
    // Measured: 70%, 385 s, 28.4, 146
    { victorias: [63, 77], segundos: [365, 405], despertadas: [26.1, 30.7], bajas: [134, 158] },
    // Measured: 56%, 379 s, 30.3, 188
    { victorias: [49, 63], segundos: [359, 399], despertadas: [28.2, 32.4], bajas: [174, 202] },
  ],
};

/**
 * In the normal difficulty a team of `medio` always wins, and what makes the game a little easier or harder is not seen.
 * Here it almost always loses, so what tells is how: how long it lasts, how much it gives the beast and what its corn does.
 * Nothing is a target. The margin is 0.15 times the spread of one game, measured in 2000 on 2026-12-30. The gate plays 40
 * games: before the Queen, none of 8 seeds failed. With 60 games, `NIGHT.perDay` at 11, 12, 14 or 15 and the damage of
 * `CORN_SHOT` at 9 or 13 all left the bands.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 293 s, 285, 2560, 195. It wins 5%: a band for that would also take a team that never wins.
    { segundos: [282, 304], bajas: [267, 303], porMaiz: [2378, 2742], prisa: [188.5, 201.5] },
    // Measured: 20%, 392 s, 513, 6008, 238, 1718
    {
      victorias: [15, 25],
      segundos: [384, 400],
      bajas: [495, 531],
      porMaiz: [5775, 6241],
      prisa: [233.5, 241.5],
      comidaDada: [1676, 1760],
    },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
