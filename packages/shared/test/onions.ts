import { ENEMIES, Shot, TEARS, isInTears, type Enemy, type World } from '../src/index.ts';
import { hurts } from './bosses.ts';
import { length } from './ground.ts';

// What a bot thinks of the tears of an onion.

interface Foe {
  readonly e: Enemy;
  readonly d: number;
}
/** What an enemy that cannot hit anybody for a while is worth, and how much more if it is at the heart. */
const HELD = { usual: 12, atHeart: 25 };
/** Seconds that they stay in the tears, more or less. */
const STAYS = 3;

const isNew = ({ e }: Foe): boolean => e.crying === 0 && ENEMIES[e.kind].family !== 'nest';
/** Whoever already cries does not cry twice. */
export const held = (foe: Foe): number => (!isNew(foe) ? 0 : length(foe.e.x, foe.e.y) < 60 ? HELD.atHeart : HELD.usual);
export const soaked = (foe: Foe): number =>
  isNew(foe) ? hurts(foe.e, TEARS.damage) + TEARS.stings * STAYS : hurts(foe.e, TEARS.damage);
export const inReach = ({ d }: Foe): boolean => d <= TEARS.range;
/** Whoever already cries does not cry more. */
export const canCry =
  (w: World) =>
  ({ e, d }: Foe): boolean =>
    d <= TEARS.range && e.crying === 0 && !w.projectiles.some((s) => s.kind === Shot.Tears && isInTears(s, e));
