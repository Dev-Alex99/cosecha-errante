import type { CDPSession } from 'puppeteer-core';

/** The part of a heap snapshot of Chrome that says how much there is of each type. */
interface Snapshot {
  snapshot: { meta: { node_fields: string[]; node_types: [string[], ...unknown[]] } };
  nodes: number[];
}

/** Bytes of each type of thing: `array`, `object`, `code`, `native`… */
export type Heap = Record<string, number>;

/** What there is in the memory of the page after collecting the garbage. */
export async function readHeap(cdp: CDPSession): Promise<Heap> {
  let text = '';
  const add = ({ chunk }: { chunk: string }): void => void (text += chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', add);
  // It collects the garbage first.
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', add);

  const { snapshot, nodes } = JSON.parse(text) as Snapshot;
  const { node_fields: fields, node_types: types } = snapshot.meta;
  const type = fields.indexOf('type'),
    size = fields.indexOf('self_size');
  const heap: Heap = Object.fromEntries(types[0].map((name) => [name, 0]));
  for (let i = 0; i < nodes.length; i += fields.length) heap[types[0][nodes[i + type]]] += nodes[i + size];
  return heap;
}

/**
 * Bytes that the game has kept from one moment to another. Without the code: the engine goes on optimizing functions for
 * hundreds of restarts, 10 kB in each one. And type by type, because the browser lets go of some 30 kB of its own
 * meanwhile, and in the total that hid a leak of 1.5 kB for each restart.
 */
export function keptSince(before: Heap, after: Heap): number {
  return Object.keys(after)
    .filter((type) => type !== 'code')
    .reduce((sum, type) => sum + Math.max(0, after[type] - before[type]), 0);
}
