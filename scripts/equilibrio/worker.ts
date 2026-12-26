import { parentPort, workerData } from 'node:worker_threads';
import { playRun } from '../../packages/shared/test/bot.ts';
import type { Job } from './run.ts';

const { jobs, act } = workerData as { jobs: Job[]; act: boolean };
for (const { index, players, seed } of jobs) parentPort!.postMessage({ index, result: playRun(players, seed, act) });
