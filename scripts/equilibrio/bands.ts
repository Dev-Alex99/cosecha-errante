import { Difficulty } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, readonly [min: number, max: number]>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'victorias de medio con 1 jugador en la normal, el objetivo (60-75%); lo demás, lo que daba el juego el 2026-12-30, con la última noche';

/**
 * Only one is the DESIGN TARGET: who plays alone without a plan wins from 60 to 75% of the times (docs/DISENO.md). A bigger
 * team gets as many enemies for each one and shares out the bites, so it wins more, and nobody has to bring that down. The
 * rest is what the game gave on 2026-12-30, the mean of 1000 games with room around it, and only says that the balance has
 * moved: also those of `aLoMismo`, the beginners, whose own plants beat them (issue #130). A metric without a band is shown
 * but not judged.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 68%, 395 s, 95, 48, 5.4, 0.01
    {
      victorias: [60, 75],
      segundos: [380, 410],
      vidaBestia: [79, 111],
      bajas: [41, 55],
      despertadas: [3.7, 7.1],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 219, 134, 19.2, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [201, 237],
      bajas: [120, 146],
      despertadas: [16.4, 22],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 229, 195, 12.6, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [211, 240],
      bajas: [178, 212],
      despertadas: [10.6, 14.6],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 227, 269, 11.7, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [209, 240],
      bajas: [247, 291],
      despertadas: [9.7, 13.5],
      caidas: [0, 0.4],
    },
  ],
  aLoMismo: [
    // Measured: 81%, 410 s, 12.6, 58. Without the help of a content beast it was 51%, but with `contentGrowth` at 1.005 or
    // at 0.96 it is more than 80% too: the times of this bot and of the plants fall in step, and every seed has the same.
    { victorias: [74, 88], segundos: [396, 420], despertadas: [10.7, 14.5], bajas: [50, 66] },
    // Measured: 43%, 311 s, 19.1, 82
    { victorias: [36, 50], segundos: [291, 331], despertadas: [16.9, 21.3], bajas: [73, 91] },
    // Measured: 70%, 381 s, 26.9, 153
    { victorias: [62, 76], segundos: [361, 401], despertadas: [24.5, 29.1], bajas: [141, 165] },
    // Measured: 39%, 344 s, 27.4, 169
    { victorias: [32, 46], segundos: [324, 364], despertadas: [25.2, 29.4], bajas: [155, 183] },
  ],
};

/**
 * In the normal difficulty a team of `medio` always wins, and what makes the game a little easier or harder is not seen.
 * Here it almost always loses, so what tells is how: how long it lasts, how much it gives the beast and what its corn does.
 * Nothing is a target. The margin is 0.15 times the spread of one game, measured in 2000 on 2026-12-30. The gate plays 40
 * games: of the same rules, 1 of 50 reports fails by chance. With `NIGHT.perDay` 9 or 13 and `CORN_SHOT.damage` 7 or 15 all
 * of 10 fail; with `perDay` 10 and with the corn at 9 or 13, 9 of 10; with `perDay` 12, 7.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 295 s, 289, 2519, 201. It wins 5%: a band for that would also take a team that never wins.
    { segundos: [284, 306], bajas: [271, 307], porMaiz: [2337, 2701], prisa: [194, 207] },
    // Measured: 15%, 374 s, 525, 5421, 239, 1674
    {
      victorias: [10, 20],
      segundos: [366, 382],
      bajas: [507, 543],
      porMaiz: [5189, 5654],
      prisa: [235.5, 243],
      comidaDada: [1632, 1715],
    },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
