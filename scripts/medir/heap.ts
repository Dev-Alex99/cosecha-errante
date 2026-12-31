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
 * How much there is more of something, in the stretch between two moments where it grows the most, or in all of them.
 * What the page lets go of in one, as whatever waited for a deadline that has passed, does not make up for what it keeps
 * in another: that hid a leak of a listener for each restart as soon as the page was 20 s old.
 */
export function grownThrough(moments: readonly number[]): number {
  const stretches = moments.slice(1).map((after, i) => after - moments[i]);
  return Math.max(moments.at(-1)! - moments[0], ...stretches);
}

/**
 * Bytes of each type that the game keeps from one moment to the last, the largest first. The moments are as far from each
 * other, and only what grows in every stretch counts, as much as in the one where it grows the least: what is made once
 * and kept, as the animation of something seen for the first time, is not a leak. Nor does what grows make up for what
 * does not: the browser lets go of some 30 kB of its own meanwhile, and in the total that hid a leak of 1.5 kB for each
 * restart.
 */
export function keptThrough(moments: readonly Heap[]): [type: string, bytes: number][] {
  const stretches = moments.slice(1).map((after, i) => [moments[i], after] as const);
  return Object.keys(moments.at(-1)!)
    .map((type): [string, number] => {
      const least = Math.min(...stretches.map(([before, after]) => (after[type] ?? 0) - (before[type] ?? 0)));
      return [type, least * stretches.length];
    })
    .filter(([, bytes]) => bytes > 0)
    .toSorted(([, a], [, b]) => b - a);
}
