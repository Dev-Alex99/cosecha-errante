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
    // Measured: 73%, 332 s, 118, 37, 3.9, 0.02
    {
      victorias: [60, 75],
      segundos: [322, 352],
      vidaBestia: [102, 134],
      bajas: [31, 44],
      despertadas: [2, 5.4],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 325 s, 230, 94, 14.4, 0
    {
      victorias: [95, 100],
      segundos: [310, 338],
      vidaBestia: [208, 240],
      bajas: [80, 102],
      despertadas: [10.8, 15.8],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 315 s, 240, 119, 9.4, 0
    {
      victorias: [95, 100],
      segundos: [301, 329],
      vidaBestia: [221, 240],
      bajas: [104, 132],
      despertadas: [6.8, 10.4],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 318 s, 240, 163, 8.8, 0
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
    // Measured: 87%, 324 s, 9.3, 46. Without the help of a content beast it was 51%, but with `contentGrowth` at 1.005 or
    // at 0.96 it is more than 80% too: the times of this bot and of the plants fall in step, and every seed has the same.
    { victorias: [80, 94], segundos: [307, 341], despertadas: [7.6, 11.4], bajas: [39, 53] },
    // Measured: 19%, 205 s, 11.6, 47. In a team, most of what they gained with the upgrades of the farm is because of
    // the bigger rations: they win from 5 to 14 more than before.
    { victorias: [12, 26], segundos: [188, 222], despertadas: [9.5, 13.7], bajas: [39, 55] },
    // Measured: 30%, 232 s, 16.1, 83
    { victorias: [23, 37], segundos: [215, 249], despertadas: [13.9, 18.3], bajas: [73, 93] },
    // Measured: 6%, 113 s, 11.5, 37
    { victorias: [0, 12], segundos: [97, 129], despertadas: [9.4, 13.6], bajas: [29, 45] },
  ],
};

/**
 * In the normal difficulty a team of `medio` always wins, and what makes the game a little easier or harder is not seen.
 * Here it wins about seven of every ten times with four. Nothing is a target. The margin is 0.15 times the spread of one game,
 * measured in 1000 on 2026-12-30. The gate plays 40 games: of the same rules, 1 of 60 reports fails by chance, and with 20
 * it was 13 of 120. With `NIGHT.perDay` 9 or 13 all of them fail, with `CORN_SHOT.damage` 7, 24 of 25, and with 15, 18.
 */
const HARD: Bands = {
  medio: [
    {},
    {},
    // Measured in 2000: 22%, 280 s, 260. The beast ends with 41 of life, because it loses three of every four games: that
    // says the same as the wins.
    { victorias: [16, 28], segundos: [271, 289], bajas: [251, 271] },
    // Measured in 2000: 67%, 331 s, 120, 420. The first 20 games of the gate win 40%, and the first 60, 58%.
    { victorias: [60, 75], segundos: [326, 336], vidaBestia: [107, 133], bajas: [414, 427] },
  ],
};

export const BANDS: Readonly<Record<Difficulty, Bands>> = { [Difficulty.Normal]: NORMAL, [Difficulty.Hard]: HARD };
