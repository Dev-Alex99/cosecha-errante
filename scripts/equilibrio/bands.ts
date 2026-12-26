import type { Metric } from './metrics.ts';

/** Lowest and highest accepted mean of the `medio` bots, both included. One entry for each number of players, starting with one. */
export type Bands = readonly Partial<Record<Metric, readonly [min: number, max: number]>>[];

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN = 'victorias, el objetivo (40-60%); lo demás, lo que daba el juego el 2026-12-26';

/**
 * Of the normal difficulty. The victories are the DESIGN TARGET: who does not coordinate wins about half of the times
 * (docs/DISENO.md). The rest is NOT: it is the mean of 1000 games on 2026-12-26 with room around it, and only says that
 * the balance has moved. A metric without a band is shown but not judged.
 */
export const BANDS: Bands = [
  // Measured: 54%, 340 s, 51, 49, 6.0, 0.13
  {
    victorias: [40, 60],
    segundos: [325, 355],
    vidaBestia: [35, 67],
    bajas: [43, 55],
    despertadas: [4.5, 8],
    caidas: [0, 0.4],
  },
  // Measured: 57%, 351 s, 46, 154, 11.2, 0.28
  {
    victorias: [40, 60],
    segundos: [338, 365],
    vidaBestia: [30, 62],
    bajas: [142, 166],
    despertadas: [9, 13.5],
    caidas: [0, 0.6],
  },
  // Measured: 52%, 371 s, 84, 185, 3.6, 1.26
  {
    victorias: [40, 60],
    segundos: [358, 385],
    vidaBestia: [65, 103],
    bajas: [170, 200],
    despertadas: [2, 5.5],
    caidas: [0.8, 1.8],
  },
  // Measured: 54%, 389 s, 89, 245, 5.5, 2.2
  {
    victorias: [40, 60],
    segundos: [376, 402],
    vidaBestia: [70, 108],
    bajas: [228, 262],
    despertadas: [3.5, 7.5],
    caidas: [1.5, 3],
  },
];
