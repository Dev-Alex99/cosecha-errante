import type { CDPSession } from 'puppeteer-core';

/** The part of a heap snapshot of Chrome that says how much there is of each thing. */
interface Snapshot {
  snapshot: { meta: { node_fields: string[]; node_types: [string[], ...unknown[]] } };
  nodes: number[];
  strings: string[];
}

/** Bytes of each type of thing: `array`, `object`, `string`… What is not of the engine goes by name: `native Text`. */
export type Heap = Record<string, number>;

/**
 * What grows without the game keeping anything. The list where the engine notes what it has optimized, which is as long
 * as the code is. The tables of the browser, which double their size at once and may take thousands of restarts to be
 * full: whatever is in them does count. And its log of what has moved in the interface, that stops at 150.
 */
const NOT_THE_GAME =
  /^(system \/ WeakArrayList|blink::Heap(HashTable|Vector)Backing<.*|LayoutShift(Attribution)?|DOMRectReadOnly)$/s;

/** What there is in the memory of the page after collecting the garbage, without what is not of the game. */
export async function readHeap(cdp: CDPSession): Promise<Heap> {
  let text = '';
  const add = ({ chunk }: { chunk: string }): void => void (text += chunk);
  cdp.on('HeapProfiler.addHeapSnapshotChunk', add);
  // It collects the garbage first.
  await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
  cdp.off('HeapProfiler.addHeapSnapshotChunk', add);

  const { snapshot, nodes, strings } = JSON.parse(text) as Snapshot;
  const { node_fields: fields, node_types: types } = snapshot.meta;
  const [type, name, size] = ['type', 'name', 'self_size'].map((field) => fields.indexOf(field));
  const heap: Heap = {};
  for (let i = 0; i < nodes.length; i += fields.length) {
    const kind = types[0][nodes[i + type]];
    // The engine goes on optimizing functions for hundreds of restarts, 10 kB in each one.
    if (kind === 'code') continue;
    let key = kind;
    if (kind === 'native') {
      const what = strings[nodes[i + name]];
      if (NOT_THE_GAME.test(what)) continue;
      key = `native ${what}`;
    }
    heap[key] = (heap[key] ?? 0) + nodes[i + size];
  }
  return heap;
}

/**
 * Bytes that the game has kept from one moment to another. Only what grows: the browser lets go of some 30 kB of its own
 * meanwhile, and in the total that hid a leak of 1.5 kB for each restart.
 */
export function keptSince(before: Heap, after: Heap): number {
  console.log(
    'KEPT',
    Object.keys(after)
      .map((k) => [k, after[k] - (before[k] ?? 0)] as const)
      .filter(([, d]) => Math.abs(d) > 700)
      .toSorted((a, b) => b[1] - a[1])
      .map(([k, d]) => `${k} ${(d / 1000).toFixed(1)}`)
      .join(' · '),
  );
  return Object.keys(after).reduce((sum, key) => sum + Math.max(0, after[key] - (before[key] ?? 0)), 0);
}
