import {
  BED_PLOTS,
  MOUTH,
  PLOTS,
  Stage,
  foodOf,
  type CropKind,
  type Player,
  type PlayerInput,
  type World,
} from '../src/index.ts';
import { fedBy, isCure } from './larder.ts';
import { wayTo } from './walk.ts';

// Where things are for the bots with a plan, how they get there and who of them goes.

export type Point = Record<'x' | 'y', number>;

/** Food in the beast under which whoever is closest feeds it. */
const URGENT = 25;

/** Several times faster than `Math.hypot`, and a report spends most of its time here. */
export const length = (x: number, y: number): number => Math.sqrt(x * x + y * y);
export const distance = (a: Point, b: Point): number => length(a.x - b.x, a.y - b.y);
export const bedOf = (plot: number): Point => PLOTS[plot - (plot % BED_PLOTS) + 1];
/** How much farther away than it is a plot looks, by what there is to do in it: what cannot wait goes first. */
export const DRY = 60,
  EMPTY = 75;
/** With a well, the whole bed is planted before it is watered, and then from the plant with the most dry ones next to it. */
export function thirst(w: World, i: number): number {
  if (w.shell().spill === 0) return DRY;
  const near = [...w.plots.keys()].filter(
    (j) => j !== i && Math.abs(j - i) <= w.shell().spill && bedOf(j) === bedOf(i),
  );
  if (near.some((j) => w.plots[j].stage === Stage.Empty)) return 2 * EMPTY;
  return DRY - 25 * near.filter((j) => w.plots[j].stage === Stage.Dry).length;
}
/** From the top, clockwise: past the mouth first. */
const turnOf = ({ x, y }: Point): number => (Math.atan2(x, -y) + Math.PI * 2.1) % (Math.PI * 2);
/** The plots by their turn around the heart, whole beds, so that what each one looks after is together. */
export const ORDER = [...PLOTS.keys()].sort((a, b) => turnOf(bedOf(a)) - turnOf(bedOf(b)) || a - b);

/** Walks to a point. True when it is already there. */
export function go(from: Point, target: Point, stop: number, input: PlayerInput): boolean {
  const to = wayTo(from, target);
  if (to !== target) stop = -1;
  const d = distance(from, to);
  if (d <= stop) return true;
  input.mx = Math.round(((to.x - from.x) / d) * 127);
  input.my = Math.round(((to.y - from.y) / d) * 127);
  return false;
}

/**
 * The ids of those who are connected: whoever is not has no part of the work. Whoever feeds the beast from afar goes first,
 * and so gets the beds that are closest to its mouth.
 */
export function teamOf(w: World): number[] {
  const ids: number[] = [];
  let throws = false;
  for (const { id, absent } of w.players.values()) {
    if (absent) continue;
    ids.push(id);
    throws ||= w.statsOf(id).mouthReach > MOUTH.r;
  }
  return throws ? ids.sort((a, b) => w.statsOf(b).mouthReach - w.statsOf(a).mouthReach) : ids;
}

/**
 * Who feeds it. What heals it or hurries it, whoever seasons it. By night, whoever feeds it from afar, who does not leave
 * the fight for it. If not, the closest to the mouth and, if somebody's rations are bigger, only among them, unless there
 * is no time to wait for them.
 */
export function feederOf(w: World, crop: CropKind): Player | null {
  const cook = isCure(w, crop) ? nearest(w, MOUTH, (p) => w.statsOf(p.id).spice > 1) : null;
  const thrower = w.night ? nearest(w, MOUTH, (p) => w.statsOf(p.id).mouthReach > MOUTH.r) : null;
  if (cook ?? thrower) return cook ?? thrower;
  const best = w.food <= URGENT ? 0 : fedBy(w, crop);
  return nearest(w, MOUTH, (p) => foodOf(crop, w.statsOf(p.id)) >= best);
}

/** Of those standing. */
export function nearest(w: World, to: Point, suits: (p: Player) => boolean = () => true): Player | null {
  let best: Player | null = null;
  for (const p of w.players.values())
    if (!p.absent && !p.downed && suits(p) && (!best || distance(p.mover, to) < distance(best.mover, to))) best = p;
  return best;
}
