import { BUILDINGS, FOUNTAIN, PLAYER, WAY } from '../src/index.ts';
import type { Point } from './ground.ts';

type Walls = Record<'left' | 'right' | 'top' | 'bottom', number>;
const HOUSES = Object.values(BUILDINGS).flatMap(({ walls }) => walls ?? []);

/** From how far they start to go round the fountain, and how close to it they do it. */
const TOUCHES = PLAYER.radius + 1,
  ROUND = PLAYER.radius + 4;

/** Whether somebody who goes straight from one place to the other walks into those walls. */
function isInTheWay({ left, right, top, bottom }: Walls, from: Point, to: Point): boolean {
  let [enters, leaves] = [0, 1];
  for (const [at, goes, low, high] of [
    [from.x, to.x - from.x, left - TOUCHES, right + TOUCHES],
    [from.y, to.y - from.y, top - TOUCHES, bottom + TOUCHES],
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

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
/** The corner of a house to go to first, so that the whole way round it is the shortest. */
function cornerOf(house: Walls, from: Point, to: Point): Point {
  const [west, east, north, south] = [house.left - ROUND, house.right + ROUND, house.top - ROUND, house.bottom + ROUND];
  const corners = [
    { x: west, y: north },
    { x: east, y: north },
    { x: east, y: south },
    { x: west, y: south },
  ];
  const rest = corners.map((at, i) =>
    isInTheWay(house, at, to)
      ? Math.min(...[corners[(i + 1) % 4], corners[(i + 3) % 4]].map((next) => far(at, next) + far(next, to)))
      : far(at, to),
  );
  let best = corners[0],
    least = Infinity;
  for (const [i, at] of corners.entries()) {
    const long = far(from, at) + rest[i];
    if (long >= least || isInTheWay(house, from, at)) continue;
    least = long;
    best = at;
  }
  return best;
}

/** Where to go first to get there: between the shell and the village there is only one way, and in it, the fountain. */
export function wayTo(from: Point, to: Point): Point {
  const { from: shell, to: hill } = WAY;
  let next = from.x > hill.x + 8 ? hill : from.x > shell.x + 12 && to.x < shell.x ? shell : to;
  if (to.x > hill.x) next = from.x < shell.x - 8 ? shell : from.x < hill.x - 8 ? hill : to;
  const house = HOUSES.find((walls) => isInTheWay(walls, from, next));
  if (house) return cornerOf(house, from, next);
  return isInTheWay(FOUNTAIN, from, next) ? round(from, next) : next;
}
