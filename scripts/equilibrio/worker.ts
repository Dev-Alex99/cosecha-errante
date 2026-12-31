import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import type { Difficulty, Route } from '../../packages/shared/src/index.ts';
import type { Job } from './run.ts';

type RunModule = typeof import('../../packages/shared/test/run.ts');

interface Rules {
  act: boolean;
  shared: string;
  difficulty: Difficulty;
  route: Route;
  granary: number;
  stretches: number;
  lookout: number;
  workshop: number;
}
const { act, shared, difficulty, route, granary, stretches, lookout, workshop } = workerData as Rules;
const { playRun } = (await import(pathToFileURL(join(shared, 'test/run.ts')).href)) as RunModule;
// It plays one job after another, until there are none left.
parentPort!.on('message', (job: Job | null) => {
  if (job)
    parentPort!.postMessage({
      index: job.index,
      result: playRun(
        job.players,
        job.seed,
        job.strategy,
        act,
        difficulty,
        route,
        granary,
        stretches,
        lookout,
        workshop,
      ),
    });
  else parentPort!.close();
});
