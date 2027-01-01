import {
  Btn,
  Crop,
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
  type World,
} from '../src/index.ts';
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
    d <= TEARS.range && e.crying === 0 && !w.projectiles.some((s) => isCloud(s.kind) && isInTears(s, e));

/** What a dry plot under the tears of whoever waters with them adds to those who cry. */
export const WATERED = 15;
/** From here on it throws one only for them: on foot, one at a time, they take longer. */
const WORTH_A_TRIP = 9;
export const dryUnder = (w: World, at: { x: number; y: number }): number =>
  w.plots.filter((plot, i) => plot.stage === Stage.Dry && !plot.frozen && isInTears(at, PLOTS[i])).length;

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
