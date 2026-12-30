import { Difficulty } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, readonly [min: number, max: number]>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'victorias de medio con 1 jugador en la normal, el objetivo (60-75%); lo demás, lo que daba el juego el 2026-12-30, con lo que se construye en el caparazón';

/**
 * Only one is the DESIGN TARGET: who plays alone without a plan wins from 60 to 75% of the times (docs/DISENO.md). A bigger
 * team gets as many enemies for each one and shares out the bites, so it wins more, and nobody has to bring that down. The
 * rest is what the game gave on 2026-12-30, the mean of 600 games with room around it, and only says that the balance has
 * moved: also those of `aLoMismo`, the beginners, whose own plants beat them (issue #130). What is built on the shell (issue #111) helps
 * them most when they are four: from 48% to 58%. A metric without a band is shown
 * but not judged.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 69%, 398 s, 105, 51, 5.6, 0.02
    {
      victorias: [60, 75],
      segundos: [383, 413],
      vidaBestia: [89, 121],
      bajas: [44, 58],
      despertadas: [3.9, 7.3],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 232, 132, 19.7, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [214, 240],
      bajas: [119, 145],
      despertadas: [16.9, 22.5],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 233, 194, 12.8, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [215, 240],
      bajas: [177, 211],
      despertadas: [10.6, 14.6],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 234, 270, 12.2, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [216, 240],
      bajas: [248, 292],
      despertadas: [10.3, 14.1],
      caidas: [0, 0.4],
    },
  ],
  aLoMismo: [
    // Measured: 86%, 411 s, 12.5, 61. Before the shell, without the help of a content beast it was 51%, but with `contentGrowth` at 1.005 or
    // at 0.96 it is more than 80% too: the times of this bot and of the plants fall in step, and every seed has the same.
    { victorias: [79, 93], segundos: [399, 423], despertadas: [10.6, 14.4], bajas: [53, 69] },
    // Measured: 47%, 316 s, 20.7, 85
    { victorias: [40, 54], segundos: [296, 336], despertadas: [18.5, 22.9], bajas: [76, 94] },
    // Measured: 73%, 381 s, 28, 154
    { victorias: [66, 80], segundos: [361, 401], despertadas: [25.7, 30.3], bajas: [142, 166] },
    // Measured: 58%, 375 s, 30, 197
    { victorias: [51, 65], segundos: [355, 395], despertadas: [27.9, 32.1], bajas: [183, 211] },
  ],
};

/**
 * In the normal difficulty a team of `medio` always wins, and what makes the game a little easier or harder is not seen.
 * Here it almost always loses, so what tells is how: how long it lasts, how much it gives the beast and what its corn does.
 * Nothing is a target. The margin is 0.15 times the spread of one game, measured in 2000 on 2026-12-30. The gate plays 40
 * games: with these rules, none of 8 seeds fails. With 60 games, `NIGHT.perDay` at 11, 12, 14 or 15 and the damage of
 * `CORN_SHOT` at 9 or 13 all leave the bands.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 287 s, 295, 2549, 194. It wins 5%: a band for that would also take a team that never wins.
    { segundos: [276, 298], bajas: [277, 313], porMaiz: [2367, 2731], prisa: [187.5, 200.5] },
    // Measured: 26%, 371 s, 559, 5838, 237, 1663
    {
      victorias: [21, 31],
      segundos: [363, 379],
      bajas: [541, 577],
      porMaiz: [5605, 6071],
      prisa: [233, 241],
      comidaDada: [1621, 1705],
    },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
