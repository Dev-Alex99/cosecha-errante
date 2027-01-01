import {
  Btn,
  Crop,
  DT,
  ENEMIES,
  PLOTS,
  Shot,
  Stage,
  TEARS,
  computeStats,
  isCloud,
  isInTears,
  type Enemy,
  type Player,
  type PlayerInput,
  type PlayerStats,
  type World,
} from '../src/index.ts';
import { hurts, isBoss } from './bosses.ts';
import { length } from './ground.ts';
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
    if (isCloud(s.kind)) return isInTears(s, at);
    const left = s.life * DT;
    return s.kind === Shot.Onion && isInTears({ x: s.x + s.vx * left, y: s.y + s.vy * left }, at);
  });
}
const isNew = (w: World, { e }: Foe): boolean =>
  e.crying === 0 && ENEMIES[e.kind].family !== 'nest' && !isClouded(w, e);
/** Whoever already cries does not cry twice. */
const held = (w: World, foe: Foe): number =>
  !isNew(w, foe) ? 0 : length(foe.e.x, foe.e.y) < 60 ? HELD.atHeart : HELD.usual;
export const soaked = (w: World, foe: Foe): number =>
  isNew(w, foe) ? hurts(foe.e, TEARS.damage) + TEARS.stings * STAYS : hurts(foe.e, TEARS.damage);
export const inReach = ({ d }: Foe): boolean => d <= TEARS.range;
/** With an onion. Whoever already cries does not cry more. */
export const canCry =
  (w: World) =>
  ({ e, d }: Foe): boolean =>
    w.stock[Crop.Onion] > 0 && d <= TEARS.range && e.crying === 0 && !isClouded(w, e);
/** The boss at which to throw an onion now, if that is what it does and there is one. */
export const toDrown = (
  w: World,
  { useCd }: Player['mover'],
  { drowns }: Pick<Policy, 'drowns'>,
  foes: readonly Foe[],
): Enemy | undefined => (drowns && useCd === 0 ? foes.filter(canCry(w)).find(({ e }) => isBoss(e))?.e : undefined);

/** What a dry plot under the tears of whoever waters with them adds to those who cry. */
const WATERED = 15;
/** From here on it throws one only for them: on foot, one at a time, they take longer. */
const WORTH_A_TRIP = 2;
const dryUnder = (w: World, at: { x: number; y: number }): number =>
  w.plots.filter((plot, i) => plot.stage === Stage.Dry && !plot.frozen && isInTears(at, PLOTS[i])).length;

/** What an onion thrown there is worth besides what it hurts. */
export const besides = (w: World, at: { x: number; y: number }, hit: readonly Foe[], stats: PlayerStats): number =>
  hit.reduce((sum, foe) => sum + held(w, foe), stats.tearWater > 1 ? WATERED * dryUnder(w, at) : 0);

/** Where to throw an onion to water the most, if it waters. */
function drought(w: World, { mover, upgrades, guest }: Player): { x: number; y: number } | null {
  if (computeStats(upgrades, guest).tearWater <= 1 || w.stock[Crop.Onion] === 0) return null;
  const spots = PLOTS.slice(0, w.plots.length).filter(({ x, y }) => length(x - mover.x, y - mover.y) < TEARS.range);
  const best = spots.reduce<{ at: { x: number; y: number } | null; dry: number }>(
    (most, at) => {
      const dry = dryUnder(w, at);
      return dry > most.dry ? { at, dry } : most;
    },
    { at: null, dry: WORTH_A_TRIP - 1 },
  );
  // One that is on its way is enough.
  return w.projectiles.some(({ kind }) => kind === Shot.Onion) ? null : best.at;
}

/** Shoots an onion for what is dry, if there was nothing better to shoot, and says where to aim. */
export function cryOver(w: World, p: Player, input: PlayerInput): { x: number; y: number } | null {
  const at = p.mover.useCd === 0 && !(input.buttons & Btn.Use) ? drought(w, p) : null;
  if (at) Object.assign(input, { crop: Crop.Onion, buttons: input.buttons | Btn.Use });
  return at;
}
