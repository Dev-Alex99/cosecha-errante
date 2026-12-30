import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, readonly [min: number, max: number]>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN =
  'victorias de medio con 1 jugador, el objetivo (60-75%); lo demás, lo que daba el juego el 2026-12-30';

/**
 * Of the normal difficulty. Only one is the DESIGN TARGET: who plays alone without a plan wins from 60 to 75% of the
 * times (docs/DISENO.md). A bigger team gets as many enemies for each one, so it wins more, and nobody has to bring that
 * down. The rest is what the game gave on 2026-12-30, the mean of 1000 games with room around it, and only says that the
 * balance has moved: also those of `aLoMismo`, the beginners, whose own plants beat them (issue #130). A metric without a
 * band is shown but not judged.
 */
export const BANDS: Bands = {
  medio: [
    // Measured: 72%, 337 s, 118, 37, 3.7, 0.03
    {
      victorias: [60, 75],
      segundos: [322, 352],
      vidaBestia: [102, 134],
      bajas: [31, 44],
      despertadas: [2, 5.4],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 324 s, 232, 91, 13.3, 0
    {
      victorias: [95, 100],
      segundos: [310, 338],
      vidaBestia: [208, 240],
      bajas: [80, 102],
      despertadas: [10.8, 15.8],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 315 s, 240, 118, 8.6, 0
    {
      victorias: [95, 100],
      segundos: [301, 329],
      vidaBestia: [221, 240],
      bajas: [104, 132],
      despertadas: [6.8, 10.4],
      caidas: [0, 0.4],
    },
    // Measured: 100%, 317 s, 240, 160, 7.9, 0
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
    // Measured: 51%, 252 s, 7.6, 33
    { victorias: [44, 58], segundos: [235, 269], despertadas: [5.7, 9.5], bajas: [26, 40] },
    // Measured: 13%, 202 s, 11.6, 44
    { victorias: [6, 20], segundos: [185, 219], despertadas: [9.5, 13.7], bajas: [36, 52] },
    // Measured: 14%, 214 s, 14.2, 69
    { victorias: [7, 21], segundos: [197, 231], despertadas: [12, 16.4], bajas: [59, 79] },
    // Measured: 1%, 119 s, 10.9, 39
    { victorias: [0, 6], segundos: [103, 135], despertadas: [8.9, 12.9], bajas: [31, 47] },
  ],
};
