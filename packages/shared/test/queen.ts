import {
  AWAKENED,
  ENEMIES,
  EnemyKind,
  FIRST_REIGN,
  LAST_REIGN,
  Nest,
  QUEEN,
  SOB,
  angleDiff,
  armourOf,
  sec,
  type Enemy,
  type Reign,
  type World,
} from '../src/index.ts';
import { DASH } from '../src/content/minds/queen.ts';
import { hypot } from '../src/hypot.ts';

// What the bots know of the Queen, that of the forest and the one that ends the journey.

/** Farther than this nobody fires at anybody, nor do pellets get there. */
const REACH = 260;

type Point = Record<'x' | 'y', number>;
const distance = (a: Point, b: Point): number => hypot(a.x - b.x, a.y - b.y);

export const isQueen = ({ kind }: Enemy): boolean => kind === EnemyKind.NestQueen || kind === EnemyKind.LastQueen;
const reignOf = ({ kind }: Enemy): Reign => (kind === EnemyKind.LastQueen ? LAST_REIGN : FIRST_REIGN);
/** One of the nests that she lays, which still has everything inside. */
export const isLaid = ({ kind, state }: Enemy): boolean => kind === Nest.Brood && state === 'laid';
/** An awakened plant that goes for her. */
const isAlly = (w: World, e: Enemy, queen: Enemy): boolean =>
  w.defOf(e).family === 'awakened' &&
  distance(e, queen) < AWAKENED.hunts &&
  !ENEMIES[queen.kind].states[queen.state].untouchable;
/** Those worth a shot. Whoever hunts her leaves alone the plants that go for her. */
export function toFight(w: World, noticed: readonly Enemy[], hunts: boolean): readonly Enemy[] {
  const queen = hunts && noticed.find(isQueen);
  return noticed.filter((e) => e.kind !== Nest.Brood && (hunts || !isQueen(e)) && !(queen && isAlly(w, e, queen)));
}
/** Whether a shot from there towards that place, as wide as that many radians to each side, could touch her. */
export function isInTheWay(w: World, me: Point, to: Point, half: number): boolean {
  const queen = w.enemies.find(isQueen);
  if (!queen) return false;
  const { radius, tall = 0 } = ENEMIES[queen.kind] as { radius: number; tall?: number },
    aim = Math.atan2(to.y - me.y, to.x - me.x);
  // From her feet to her head, and with room for the pellet.
  return [0, 0.5, 1].some((part) => {
    const at = { x: queen.x, y: queen.y - tall * part },
      d = distance(me, at);
    if (d > REACH) return false;
    return (
      Math.abs(angleDiff(Math.atan2(at.y - me.y, at.x - me.x), aim)) < half + Math.asin(Math.min(1, (radius + 6) / d))
    );
  });
}
/** What she would get back, if a blow makes her drop it. */
export const savedFrom = (e: Enemy): number => (isQueen(e) && e.state === 'eat' ? reignOf(e).heals * e.maxHp : 0);
/** With her horns in the ground she is worth all that there is. */
export const isOpen = (e: Enemy): boolean => isQueen(e) && e.state === 'stuck';
/** How wide it is for the pellets of the corn, which spread out on the way. */
export const widthOf = (e: Enemy): number => (isQueen(e) ? 52 : 24);
/** What a blow takes from that enemy. */
export const hurts = (e: Enemy, damage: number): number => Math.max(0, damage - armourOf(ENEMIES[e.kind], e.state));

/** Without her gown she no longer strikes the ground around her. */
const isBare = ({ state }: Enemy): boolean => ENEMIES[EnemyKind.NestQueen].states[state].armour !== undefined;
/** How far from an enemy is safe. */
export function berth(e: Enemy): number {
  if (isQueen(e)) return isBare(e) ? 34 : e.state === 'raise' ? QUEEN.slam + 14 : QUEEN.near + 4;
  if (e.kind === EnemyKind.Onion) return SOB.radius + 14;
  return e.kind === EnemyKind.Pumpkin ? 60 : e.kind === EnemyKind.Chili ? 50 : 34;
}

/** Ticks from when she says where she goes until somebody has understood it. */
const READS = sec(0.4);
/** Where to go to be out of her way, for whoever is in it. */
export function outOfWay(w: World, me: Point, margin: number): Point | null {
  const queen = w.enemies.find((e) => isQueen(e) && ((e.state === 'aim' && e.age >= READS) || e.state === 'charge'));
  if (!queen) return null;
  const dx = queen.dx - queen.x,
    dy = queen.dy - queen.y,
    long = hypot(dx, dy) || 1;
  const along = ((me.x - queen.x) * dx + (me.y - queen.y) * dy) / long,
    side = ((me.y - queen.y) * dx - (me.x - queen.x) * dy) / long;
  const wide = DASH.wide + margin;
  if (Math.abs(side) >= wide || along < -wide || along > long + wide) return null;
  const k = side >= 0 ? 60 : -60;
  return { x: me.x - (dy / long) * k, y: me.y + (dx / long) * k };
}

/** Which charge of hers this one is, for whoever asks in each tick: each one is another blow to dodge. */
export class Charges {
  private state: string | undefined;
  private many = 0;

  now(w: World): number {
    const state = w.enemies.find(isQueen)?.state;
    if (state === 'aim' && this.state !== 'aim') this.many++;
    this.state = state;
    return this.many;
  }
}
