import { Shot, TEARS, isInTears, type Enemy, type World } from '../src/index.ts';
import { hurts } from './bosses.ts';
import { length } from './ground.ts';

// What a bot thinks of the tears of an onion.

interface Foe {
  readonly e: Enemy;
  readonly d: number;
}
/** What an enemy that cannot hit anybody for a while is worth, and how much more if it is at the heart. */
const HELD = { usual: 12, atHeart: 25 };

export const held = ({ e }: Foe): number => (length(e.x, e.y) < 60 ? HELD.atHeart : HELD.usual);
export const soaked = ({ e }: Foe): number => hurts(e, TEARS.damage);
/** Whoever already cries does not cry more. */
export const canCry =
  (w: World) =>
  ({ e, d }: Foe): boolean =>
    d <= TEARS.range && e.crying === 0 && !w.projectiles.some((s) => s.kind === Shot.Tears && isInTears(s, e));
