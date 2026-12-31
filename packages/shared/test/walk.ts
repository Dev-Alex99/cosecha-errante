import { WAY } from '../src/index.ts';
import type { Point } from './ground.ts';

/** Where to go first to get there: between the shell and the village there is only one way. */
export function wayTo(from: Point, to: Point): Point {
  const { from: shell, to: hill } = WAY;
  if (to.x > hill.x) return from.x < shell.x - 8 ? shell : from.x < hill.x - 8 ? hill : to;
  return from.x > hill.x + 8 ? hill : from.x > shell.x + 12 && to.x < shell.x ? shell : to;
}
