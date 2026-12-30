import type { StrategyName } from '../../packages/shared/test/strategies.ts';
import type { Metric } from './metrics.ts';

/** The bots with bands. */
export type Judged = Extract<StrategyName, 'medio' | 'aLoMismo'>;
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = Partial<Record<Judged, readonly Partial<Record<Metric, readonly [min: number, max: number]>>[]>>;

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN = 'victorias, el objetivo (40-60%); lo demás, lo que daba el juego el 2026-12-29';

/**
 * Of the normal difficulty. The victories are the DESIGN TARGET: who does not coordinate wins about half of the times
 * (docs/DISENO.md). The rest is NOT: it is the mean of 1000 games on 2026-12-29 with room around it, and only says that
 * the balance has moved. A metric without a band is shown but not judged.
 */
export const BANDS: Bands = {
  medio: [
    // Measured: 50%, 318 s, 76, 40, 3.4, 0.09
    {
      victorias: [40, 60],
      segundos: [303, 333],
      vidaBestia: [60, 92],
      bajas: [34, 47],
      despertadas: [1.8, 5],
      caidas: [0, 0.4],
    },
    // Measured: 51%, 318 s, 64, 168, 6.5, 0.36
    {
      victorias: [40, 60],
      segundos: [304, 332],
      vidaBestia: [40, 88],
      bajas: [154, 182],
      despertadas: [4.6, 8.4],
      caidas: [0, 0.8],
    },
    // Measured: 47%, 322 s, 92, 160, 2.8, 1.2
    {
      victorias: [40, 60],
      segundos: [308, 336],
      vidaBestia: [73, 111],
      bajas: [142, 178],
      despertadas: [1.2, 4.7],
      caidas: [0.7, 1.7],
    },
    // Measured: 54%, 345 s, 103, 257, 2.7, 2.2
    {
      victorias: [40, 60],
      segundos: [331, 359],
      vidaBestia: [84, 122],
      bajas: [237, 277],
      despertadas: [1.1, 4.4],
      caidas: [1.4, 2.8],
    },
  ],
  aLoMismo: [{}, { victorias: [50, 80] }, { victorias: [50, 80] }, { victorias: [50, 80] }],
};
