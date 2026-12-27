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
  // Measured: 53%, 335 s, 50, 51, 5.4, 0.11
  {
    victorias: [40, 60],
    segundos: [320, 350],
    vidaBestia: [35, 67],
    bajas: [44, 57],
    despertadas: [3.8, 7],
    caidas: [0, 0.4],
  },
  // Measured: 53%, 358 s, 44, 202, 8.7, 0.12
  {
    victorias: [40, 60],
    segundos: [344, 372],
    // It is 0 in each game that is lost, and the ten of `verify` happen to lose more than usual.
    vidaBestia: [20, 68],
    bajas: [188, 216],
    despertadas: [6.8, 10.6],
    caidas: [0, 0.5],
  },
  // Measured: 48%, 382 s, 79, 234, 3.6, 1.1
  {
    victorias: [40, 60],
    segundos: [368, 396],
    vidaBestia: [60, 98],
    bajas: [216, 252],
    despertadas: [2, 5.5],
    caidas: [0.6, 1.6],
  },
  // Measured: 50%, 402 s, 78, 330, 3.8, 2.2
  {
    victorias: [40, 60],
    segundos: [388, 416],
    vidaBestia: [60, 98],
    bajas: [310, 350],
    despertadas: [2.2, 5.5],
    caidas: [1.4, 2.8],
  },
];
