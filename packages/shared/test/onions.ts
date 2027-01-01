import { Crop, DT, ENEMIES, Shot, TEARS, isInTears, type Enemy, type Player, type World } from '../src/index.ts';
import { hurts, isBoss } from './bosses.ts';
import { length } from './ground.ts';
import { reaches } from './reach.ts';
import type { Policy } from './strategies.ts';

// What a bot thinks of the tears of an onion.

interface Foe {
  readonly e: Enemy;
  readonly d: number;
}
/** What an enemy that cannot hit anybody for a while is worth, and how much more if it is at the heart. */
const HELD = { usual: 12, atHeart: 25 };
/** Seconds that they stay in the tears, more or less. */
const STAYS = 3;

/** Whether there is already a cloud there, or an onion on its way that will leave one. */
function isClouded(w: World, at: { x: number; y: number }): boolean {
  return w.projectiles.some((s) => {
    if (s.kind === Shot.Tears) return isInTears(s, at);
    const left = s.life * DT;
    return s.kind === Shot.Onion && isInTears({ x: s.x + s.vx * left, y: s.y + s.vy * left }, at);
  });
}
const isNew = (w: World, { e }: Foe): boolean =>
  e.crying === 0 && ENEMIES[e.kind].family !== 'nest' && !isClouded(w, e);
/** Whoever already cries does not cry twice. */
export const held = (w: World, foe: Foe): number =>
  !isNew(w, foe) ? 0 : length(foe.e.x, foe.e.y) < 60 ? HELD.atHeart : HELD.usual;
export const soaked = (w: World, foe: Foe): number =>
  isNew(w, foe) ? hurts(foe.e, TEARS.damage) + TEARS.stings * STAYS : hurts(foe.e, TEARS.damage);
export const inReach = ({ e, d }: Foe): boolean => reaches(Crop.Onion, e, d);
/** With an onion. Whoever already cries does not cry more. */
export const canCry =
  (w: World) =>
  ({ e, d }: Foe): boolean =>
    w.stock[Crop.Onion] > 0 && reaches(Crop.Onion, e, d) && e.crying === 0 && !isClouded(w, e);
/** The boss at which to throw an onion now, if that is what it does and there is one. */
export const toDrown = (
  w: World,
  { useCd }: Player['mover'],
  { drowns }: Pick<Policy, 'drowns'>,
  foes: readonly Foe[],
): Enemy | undefined => (drowns && useCd === 0 ? foes.filter(canCry(w)).find(({ e }) => isBoss(e))?.e : undefined);
