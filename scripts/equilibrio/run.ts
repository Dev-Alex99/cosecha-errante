import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { MAX_PLAYERS, TICK_RATE } from '../../packages/shared/src/index.ts';
import { StateHash } from '../../packages/shared/src/hash.ts';
import { SCENARIOS, buildWorld, type Scenario } from '../../packages/shared/src/scenarios.ts';
import { botInput, type RunResult } from '../../packages/shared/test/bot.ts';
import { METRICS, metricDef, type Bands, type Metric } from './bands.ts';

export interface Job {
  index: number;
  players: number;
  seed: number;
}

export interface Settings {
  /** Games for each number of players. */
  games: number;
  workers: number;
  /** False leaves the bots standing still, for the test that proves the bands can fail. */
  act?: boolean;
}

/** The same games whatever the number of workers. Returns the results of one, two, three and four players. */
export async function playAll({ games, workers, act = true }: Settings): Promise<RunResult[][]> {
  const jobs: Job[] = Array.from({ length: games * MAX_PLAYERS }, (_, index) => ({
    index,
    players: (index % MAX_PLAYERS) + 1,
    seed: Math.floor(index / MAX_PLAYERS) * 7919 + 1,
  }));
  const results: RunResult[] = [];
  const count = Math.min(workers, jobs.length);
  await Promise.all(
    Array.from({ length: count }, async (_, w) => {
      const worker = new Worker(new URL('worker.ts', import.meta.url), {
        workerData: { jobs: jobs.filter((job) => Math.floor(job.index / MAX_PLAYERS) % count === w), act },
      });
      worker.on('message', ({ index, result }: { index: number; result: RunResult }) => (results[index] = result));
      await once(worker, 'exit');
    }),
  );
  return Array.from({ length: MAX_PLAYERS }, (_, p) => results.filter((_r, i) => i % MAX_PLAYERS === p));
}

const SCENARIO_SECONDS = 10;

/** Bots seldom let a pumpkin wake up or fight 48 enemies at once: the scenarios cover what whole games miss. */
function scenarioHash(scenario: Scenario): string {
  const w = buildWorld(scenario);
  const hash = new StateHash();
  for (let seq = 1; seq <= SCENARIO_SECONDS * TICK_RATE; seq++) {
    for (const p of w.players.values()) w.applyInput(p.id, botInput(w, p, seq, 22));
    w.step();
    hash.add(w);
    w.events.length = 0;
  }
  return hash.toString();
}

/** One fingerprint for every game and every scenario. */
export function hashAll(results: RunResult[][]): string {
  const parts = [...results.flat().map((r) => r.hash), ...Object.values(SCENARIOS).map(scenarioHash)];
  return createHash('sha256').update(parts.join()).digest('hex').slice(0, 12);
}

export interface Estimate {
  mean: number;
  low: number;
  high: number;
}

/** The mean of a sample and where the real one is, with 95% confidence. */
export function estimate(values: readonly number[], percentage: boolean): Estimate {
  const n = values.length,
    z = 1.96;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  if (percentage) {
    // Wilson: ten wins out of ten do not prove 100%.
    const p = mean / 100,
      k = 1 + z ** 2 / n;
    const centre = (p + z ** 2 / (2 * n)) / k,
      half = (z * Math.sqrt((p * (1 - p)) / n + z ** 2 / (4 * n * n))) / k;
    return { mean, low: (centre - half) * 100, high: (centre + half) * 100 };
  }
  const variance = values.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1);
  const half = z * Math.sqrt(variance / n);
  return { mean, low: mean - half, high: mean + half };
}

export interface Row extends Estimate {
  players: number;
  metric: Metric;
  band: readonly [number, number] | undefined;
  ok: boolean;
}

/**
 * A result fails when its whole margin is outside the band, that is, when chance does not explain it. So the same
 * bands serve a few games, which only catch large changes, and many, which also catch small ones.
 */
export function judge(results: RunResult[][], bands: Bands): Row[] {
  return results.flatMap((games, i) =>
    (Object.keys(METRICS) as Metric[]).map((metric) => {
      const { read, percentage = false } = metricDef(metric);
      const e = estimate(games.map(read), percentage);
      const band = bands[i][metric];
      return { players: i + 1, metric, band, ...e, ok: !band || (e.high >= band[0] && e.low <= band[1]) };
    }),
  );
}
