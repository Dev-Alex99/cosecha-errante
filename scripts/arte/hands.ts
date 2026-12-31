import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import type { Done, Job } from './hand.ts';

/** Two are half the time. With three the machine, which other commands share, gains a second and loses a core. */
const HANDS = 2;

/**
 * Does that many jobs in threads, and gives what comes of them in their order. Each job is asked for when there is a
 * thread for it, so that the first ones do not wait for whoever prepares the last.
 */
export async function share<J extends Job>(count: number, job: (i: number) => J): Promise<Done<J>[]> {
  const results = Array<Done<J>>(count);
  let next = 0;
  const hands = Array.from({ length: Math.min(HANDS, count) }, () => new Worker(join(import.meta.dirname, 'hand.ts')));
  try {
    await Promise.all(
      hands.map(async (hand) => {
        while (next < count) {
          const i = next++;
          results[i] = await ask(hand, job(i));
        }
      }),
    );
  } finally {
    await Promise.all(hands.map((hand) => hand.terminate()));
  }
  return results;
}

function ask<J extends Job>(hand: Worker, job: J): Promise<Done<J>> {
  const { promise, resolve, reject } = Promise.withResolvers<Done<J>>();
  const ended = (code: number): void => reject(new Error(`un hilo terminó con código ${code} sin acabar su trabajo`));
  hand.once('error', reject).once('exit', ended);
  hand.once('message', (answer: { done: Done<J> } | { error: Error }) => {
    hand.off('error', reject).off('exit', ended);
    if ('error' in answer) reject(answer.error);
    else resolve(answer.done);
  });
  hand.postMessage(job);
  return promise;
}
