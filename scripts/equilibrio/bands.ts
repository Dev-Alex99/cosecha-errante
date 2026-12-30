import { Difficulty } from '../../packages/shared/src/index.ts';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, readonly [min: number, max: number]>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'victorias de medio con 1 jugador en la normal, el objetivo (60-75%); lo demás, lo que daba el juego el 2026-12-30';

/**
 * Only one is the DESIGN TARGET: who plays alone without a plan wins from 60 to 75% of the
 * times (docs/DISENO.md). A bigger team gets as many enemies for each one, so it wins more, and nobody has to bring that
 * down. The rest is what the game gave on 2026-12-30, the mean of 1000 games with room around it, and only says that the
 * balance has moved: also those of `aLoMismo`, the beginners, whose own plants beat them (issue #130). A metric without a
 * band is shown but not judged.
 */
const NORMAL: Bands = {
  medio: [
    // Measured: 70%, 332 s, 114, 37, 3.8, 0.02
    {
      victorias: [60, 75],
      segundos: [322, 352],
      vidaBestia: [102, 134],
      bajas: [31, 44],
      despertadas: [2, 5.4],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 324 s, 232, 92, 13.8, 0
    {
      victorias: [95, 100],
      segundos: [310, 338],
      vidaBestia: [208, 240],
      bajas: [80, 102],
      despertadas: [10.8, 15.8],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 314 s, 240, 119, 9.1, 0
    {
      victorias: [95, 100],
      segundos: [301, 329],
      vidaBestia: [221, 240],
      bajas: [104, 132],
      despertadas: [6.8, 10.4],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 317 s, 240, 160, 8, 0
    {
      victorias: [95, 100],
      segundos: [303, 331],
      vidaBestia: [221, 240],
      bajas: [142, 178],
      despertadas: [6.1, 9.7],
      caidas: [0, 0.4],
    },
  ],
  aLoMismo: [
    // Measured: 83%, 324 s, 9.5, 46. Without the help of a content beast it is 51%, but with `contentGrowth` at 1.005 or
    // at 0.96 it is more than 80% too: the times of this bot and of the plants fall in step, and every seed has the same.
    { victorias: [76, 90], segundos: [307, 341], despertadas: [7.6, 11.4], bajas: [39, 53] },
    // Measured: 11%, 194 s, 10.9, 42
    { victorias: [6, 20], segundos: [185, 219], despertadas: [9.5, 13.7], bajas: [36, 52] },
    // Measured: 16%, 215 s, 15.3, 71
    { victorias: [7, 21], segundos: [197, 231], despertadas: [12, 16.4], bajas: [59, 79] },
    // Measured: 1%, 104 s, 11.1, 30
    { victorias: [0, 6], segundos: [88, 120], despertadas: [9.1, 13.1], bajas: [22, 38] },
  ],
};

/**
 * In the normal difficulty a team of `medio` always wins, and what makes the game a little easier or harder is not seen.
 * Here it wins about six of every ten times with four. Nothing is a target. The margin is 0.15 times the spread of one game,
 * measured in 1000 on 2026-12-30: with 20 games of the same rules, one report in 50 fails by chance, and with
 * `NIGHT.perDay` 9 or 13, or `CORN_SHOT.damage` 7 or 15, from 41 to 50 do.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured: 266 s, 235. It wins 7%, and the life of the beast is almost always 0: neither says anything.
    { segundos: [257, 275], bajas: [226, 245] },
    // Measured: 63%, 335 s, 101, 416
    { victorias: [55, 70], segundos: [330, 340], vidaBestia: [88, 114], bajas: [409, 423] },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
