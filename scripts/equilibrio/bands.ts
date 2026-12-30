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
 * Only one is the DESIGN TARGET: who plays alone without a plan wins from 60 to 75% of the
 * times (docs/DISENO.md). A bigger team gets as many enemies for each one and shares out the bites, so it wins more, and nobody has to bring that
 * down. The rest is what the game gave on 2026-12-30, the mean of 1000 games with room around it, and only says that the
 * balance has moved: also those of `aLoMismo`, the beginners, whose own plants beat them (issue #130). A metric without a
 * band is shown but not judged.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 64%, 393 s, 91, 48, 5.4, 0.01
    {
      victorias: [60, 75],
      segundos: [378, 408],
      vidaBestia: [75, 107],
      bajas: [41, 55],
      despertadas: [3.7, 7.1],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 220, 133, 19.2, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [202, 238],
      bajas: [120, 146],
      despertadas: [16.4, 22],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 226, 197, 12.6, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [208, 240],
      bajas: [180, 214],
      despertadas: [10.6, 14.6],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 420 s, 230, 262, 11.6, 0
    {
      victorias: [94, 100],
      segundos: [410, 430],
      vidaBestia: [212, 240],
      bajas: [240, 284],
      despertadas: [9.7, 13.5],
      caidas: [0, 0.4],
    },
  ],
  aLoMismo: [
    // Measured: 79%, 407 s, 12.6, 59. Without the help of a content beast it was 51%, but with `contentGrowth` at 1.005 or
    // at 0.96 it is more than 80% too: the times of this bot and of the plants fall in step, and every seed has the same.
    { victorias: [72, 86], segundos: [394, 420], despertadas: [10.7, 14.5], bajas: [51, 67] },
    // Measured: 44%, 311 s, 19.1, 82
    { victorias: [37, 51], segundos: [291, 331], despertadas: [16.9, 21.3], bajas: [73, 91] },
    // Measured: 68%, 381 s, 26.8, 153
    { victorias: [61, 75], segundos: [361, 401], despertadas: [24.5, 29.1], bajas: [141, 165] },
    // Measured: 39%, 344 s, 27.3, 169
    { victorias: [32, 46], segundos: [324, 364], despertadas: [25.2, 29.4], bajas: [155, 183] },
  ],
};

/**
 * In the normal difficulty a team of `medio` always wins, and what makes the game a little easier or harder is not seen.
 * Here it loses, but by how much says it. Nothing is a target. The margin is 0.3 times the spread of one game, measured in
 * 2000 on 2026-12-30: with half of it, 1 of 10 reports of the same rules failed by chance. The gate plays 30 games: of the
 * same rules, none of 40 reports fails; with `NIGHT.perDay` 9 or 13, 12 of 13, and with `CORN_SHOT.damage` 7, 11 of 13.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 6%, 294 s, 288. The life of the beast is almost always 0: that says the same as the wins.
    { victorias: [0, 13], segundos: [271, 316], bajas: [252, 324] },
    // Measured: 16%, 375 s, 23, 529
    { victorias: [7, 26], segundos: [360, 391], vidaBestia: [6, 41], bajas: [494, 564] },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
