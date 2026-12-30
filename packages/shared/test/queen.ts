import { AWAKENED, ENEMIES, EnemyKind, QUEEN, type Enemy, type World } from '../src/index.ts';
import { hypot } from '../src/hypot.ts';

// What the bots know of the Queen.

const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number => hypot(a.x - b.x, a.y - b.y);

export const isQueen = ({ kind }: Enemy): boolean => kind === EnemyKind.NestQueen;
/** An awakened plant that goes for her. */
export const isAlly = (w: World, e: Enemy, queen: Enemy): boolean =>
  w.defOf(e).family === 'awakened' &&
  distance(e, queen) < AWAKENED.hunts &&
  !ENEMIES[queen.kind].states[queen.state].untouchable;
/** What a blow takes from that enemy. */
export const hurts = (e: Enemy, damage: number): number => {
  const def = ENEMIES[e.kind];
  return 'armour' in def ? Math.max(0, damage - def.armour) : damage;
};

/** How far from an enemy is safe. */
export function berth(e: Enemy): number {
  if (isQueen(e)) return e.state === 'raise' ? QUEEN.slam + 14 : QUEEN.near + 4;
  return e.kind === EnemyKind.Pumpkin ? 60 : e.kind === EnemyKind.Chili ? 50 : 34;
}
