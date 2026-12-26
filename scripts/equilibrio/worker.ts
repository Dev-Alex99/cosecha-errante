import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import type { Job } from './run.ts';

type RunModule = typeof import('../../packages/shared/test/run.ts');

const { act, shared } = workerData as { act: boolean; shared: string };
const { playRun } = (await import(pathToFileURL(join(shared, 'test/run.ts')).href)) as RunModule;
// It plays one job after another, until there are none left.
parentPort!.on('message', (job: Job | null) => {
  if (job) parentPort!.postMessage({ index: job.index, result: playRun(job.players, job.seed, job.strategy, act) });
  else parentPort!.close();
});
