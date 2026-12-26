import type { RunResult } from '../../packages/shared/test/bot.ts';

interface MetricDef {
  read: (r: RunResult) => number;
  percentage?: boolean;
}

/** What the report shows, in this order. */
export const METRICS = {
  victorias: { read: (r) => (r.won ? 100 : 0), percentage: true },
  segundos: { read: (r) => r.seconds },
  vidaBestia: { read: (r) => r.beastHp },
  bajas: { read: (r) => r.kills },
  despertadas: { read: (r) => r.awakened },
  caidas: { read: (r) => r.downs },
} as const satisfies Record<string, MetricDef>;

export type Metric = keyof typeof METRICS;
export const metricDef = (metric: Metric): MetricDef => METRICS[metric];
/** Lowest and highest accepted mean, both included. One entry for each number of players, starting with one. */
export type Bands = readonly Partial<Record<Metric, readonly [min: number, max: number]>>[];

/** Shown with every report. Change it together with the bands. */
export const BANDS_ORIGIN = 'lo que daba el juego el 2026-12-26, no un objetivo de diseño';

/**
 * TODAY'S RESULTS, NOT DESIGN TARGETS: the mean of 1000 games on 2026-12-26 with room around it. They only say that the
 * balance has moved. When the design sets a target, write it here; a metric without a band is shown but not judged.
 */
export const BANDS: Bands = [
  // Measured: 87%, 340 s, 105, 82, 15.8, 0.10
  {
    victorias: [80, 94],
    segundos: [325, 355],
    vidaBestia: [85, 125],
    bajas: [74, 90],
    despertadas: [12.5, 19],
    caidas: [0, 0.4],
  },
  // Measured: 93%, 348 s, 110, 165, 10.8, 0.15
  {
    victorias: [87, 98],
    segundos: [335, 360],
    vidaBestia: [90, 130],
    bajas: [150, 180],
    despertadas: [8.5, 13],
    caidas: [0, 0.5],
  },
  // Measured: 99.5%, 350 s, 204, 244, 2.3, 0.19
  {
    victorias: [95, 100],
    segundos: [340, 360],
    vidaBestia: [185, 225],
    bajas: [225, 265],
    despertadas: [1, 4],
    caidas: [0, 0.6],
  },
  // Measured: 100%, 352 s, 229, 333, 4.3, 0.08
  {
    victorias: [97, 100],
    segundos: [345, 360],
    vidaBestia: [215, 240],
    bajas: [310, 360],
    despertadas: [2.5, 6],
    caidas: [0, 0.4],
  },
];
