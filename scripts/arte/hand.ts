import { parentPort } from 'node:worker_threads';
import { encode, readDrawing, type DrawnEntity } from './pack.ts';
import type { Picture } from './pictures.ts';

// What each thread of hands.ts does: it draws an entity, or compresses a sheet.

/** The absolute path of a drawing. */
type ToDraw = { file: string };
type ToEncode = { sheet: Picture };
export type Job = ToDraw | ToEncode;
export type Done<J extends Job> = J extends ToDraw ? DrawnEntity : Uint8Array;

/** Given and not copied: there is a whole GB of them. */
const givenOf = (done: DrawnEntity | Uint8Array): ArrayBuffer[] =>
  'clips' in done
    ? done.clips.flatMap(({ layers }) =>
        Object.values(layers).flatMap((all) => all.map(({ data }) => data.buffer as ArrayBuffer)),
      )
    : [];

async function answer(job: Job): Promise<void> {
  try {
    const done = 'file' in job ? await readDrawing(job.file) : await encode(job.sheet);
    parentPort!.postMessage({ done }, givenOf(done));
  } catch (error) {
    parentPort!.postMessage({ error });
  }
}
parentPort?.on('message', (job: Job) => void answer(job));
