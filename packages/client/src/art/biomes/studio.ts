import type { Order, Painted } from './worker.ts';

/**
 * Has the country of a biome painted out of the thread of the game. Biomes change once in a while, so whoever paints does
 * not stay: what it leaves in its memory goes with it.
 */
export function paintApart(order: Order, signal?: AbortSignal): Promise<Painted> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Painted>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<Painted>) => resolve(data);
    worker.onerror = ({ message }) => reject(new Error(`no se pudo pintar el bioma: ${message}`));
    signal?.addEventListener('abort', () => reject(signal.reason));
    worker.postMessage(order);
  }).finally(() => worker.terminate());
}
