export interface Estimate {
  mean: number;
  low: number;
  high: number;
}

/** 95% confidence for a single figure. */
export const Z = 1.96;

/**
 * The mean of a sample and where the real one is. `percentage` is for samples of 0 and 100. The margin is never zero:
 * ten wins out of ten do not prove 100%, nor do ten games without falls prove that nobody ever falls.
 */
export function estimate(values: readonly number[], percentage = false, z = Z): Estimate {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  if (percentage) {
    // Wilson's interval.
    const p = mean / 100,
      k = 1 + z ** 2 / n;
    const centre = (p + z ** 2 / (2 * n)) / k,
      half = (z * Math.sqrt((p * (1 - p)) / n + z ** 2 / (4 * n * n))) / k;
    return { mean, low: (centre - half) * 100, high: (centre + half) * 100 };
  }
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1);
  // The same idea for something that is counted: with none seen in n games there may still be z²/n in each.
  const centre = mean + z ** 2 / (2 * n),
    half = z * Math.sqrt(variance / n + z ** 2 / (4 * n * n));
  return { mean, low: Math.min(mean, centre - half), high: centre + half };
}

/** How much the second is above the first (Newcombe's interval, from those of both). */
export function difference(before: Estimate, after: Estimate): Estimate {
  const mean = after.mean - before.mean;
  return {
    mean,
    low: mean - Math.hypot(after.mean - after.low, before.high - before.mean),
    high: mean + Math.hypot(after.high - after.mean, before.mean - before.low),
  };
}

/** Whether chance alone does not explain the difference. */
export const isReal = ({ low, high }: Estimate): boolean => low > 0 || high < 0;

/** The mean of several groups, each one with the same weight. */
export function together(groups: readonly Estimate[]): Estimate {
  const n = groups.length;
  const mean = groups.reduce((sum, g) => sum + g.mean, 0) / n;
  return {
    mean,
    low: mean - Math.hypot(...groups.map((g) => g.mean - g.low)) / n,
    high: mean + Math.hypot(...groups.map((g) => g.high - g.mean)) / n,
  };
}
