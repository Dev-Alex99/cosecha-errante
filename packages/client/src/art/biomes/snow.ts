import { AX, AY, type ToPath } from '../land.ts';
import { noise } from '../pixels.ts';
import { smooth, untrodden } from './painting.ts';

/** How high the snow is on the grass of the shell there. It covers the grass from 0 on. */
export function snowAt(x: number, y: number, path: ToPath): number {
  const [u, v] = [x + noise(x, y, 15) * 24, y + noise(x + 300, y + 300, 15) * 24];
  const heap = noise(u, v, 52) * 0.6 + noise(u + 200, v, 17) * 0.4;
  const edge = smooth(0.62, 1, Math.hypot(x / AX, y / AY));
  return heap - 0.43 + edge * 0.35 - (1 - smooth(-2, 15, untrodden(x, y, path))) * 0.5;
}
