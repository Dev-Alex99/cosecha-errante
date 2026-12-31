import { FOUNTAIN, PLAYER, WAY } from '../src/index.ts';
import type { Point } from './ground.ts';

/** From how far they start to go round the fountain, and how close to it they do it. */
const TOUCHES = PLAYER.radius + 1,
  ROUND = PLAYER.radius + 4;

/** Whether somebody who goes straight from one place to the other walks into the fountain. */
function isInTheWay(from: Point, to: Point): boolean {
  let [enters, leaves] = [0, 1];
  for (const [at, goes, low, high] of [
    [from.x, to.x - from.x, FOUNTAIN.left - TOUCHES, FOUNTAIN.right + TOUCHES],
    [from.y, to.y - from.y, FOUNTAIN.top - TOUCHES, FOUNTAIN.bottom + TOUCHES],
  ]) {
    if (goes === 0) {
      if (at <= low || at >= high) return false;
      continue;
    }
    const [one, other] = [(low - at) / goes, (high - at) / goes];
    enters = Math.max(enters, Math.min(one, other));
    leaves = Math.min(leaves, Math.max(one, other));
  }
  return enters < leaves;
}

/** By the side of the fountain that is closest to them: first out of its front, and then along it. */
function round(from: Point, to: Point): Point {
  const isAbove = from.y < (FOUNTAIN.top + FOUNTAIN.bottom) / 2,
    y = isAbove ? FOUNTAIN.top - ROUND : FOUNTAIN.bottom + ROUND,
    isOut = isAbove ? from.y <= FOUNTAIN.top - TOUCHES : from.y >= FOUNTAIN.bottom + TOUCHES;
  const goesEast = to.x > from.x;
  return { x: goesEast === isOut ? FOUNTAIN.right + ROUND : FOUNTAIN.left - ROUND, y };
}

/** Where to go first to get there: between the shell and the village there is only one way, and in it, the fountain. */
export function wayTo(from: Point, to: Point): Point {
  const { from: shell, to: hill } = WAY;
  let next = from.x > hill.x + 8 ? hill : from.x > shell.x + 12 && to.x < shell.x ? shell : to;
  if (to.x > hill.x) next = from.x < shell.x - 8 ? shell : from.x < hill.x - 8 ? hill : to;
  return isInTheWay(from, next) ? round(from, next) : next;
}
