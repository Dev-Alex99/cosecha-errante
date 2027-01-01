import { Crop, type CropKind, type Enemy, type Player, type World } from '../src/index.ts';
import { canBeBroken } from './bot.ts';
import { distance, nearest, type Point } from './ground.ts';
import { secondsOfFood, sum } from './larder.ts';
import { isLaid } from './queen.ts';
import type { Policy } from './strategies.ts';
import { isCalled } from './turnips.ts';

// Which nest a bot would open now, if any, with what and with whom.

/** Seconds of food and units in the store that must be left over to break one by day. */
const CALM = 10;
const ARMED = 3;

export interface Opening {
  nest: Enemy;
  crop: CropKind;
  /** The first of them to get there fires. */
  team: readonly Player[];
}

const crackWith = (w: World, flames: boolean): CropKind | null => {
  const crop = w.stock[Crop.Chili] > 0 && flames ? Crop.Chili : Crop.Pumpkin;
  return w.stock[crop] === 0 ? null : crop;
};

/** By day the team goes for one, the closest to all of them. */
export function shutNest(w: World, { nests, gives }: Policy): Opening | null {
  const shut = w.enemies.filter(canBeBroken);
  const fighting = w.enemies.length > shut.length;
  if (nests === 'never' || w.night || shut.length === 0 || fighting) return null;
  // What comes out goes straight to the turnip that opened it.
  const crop = w.stock[Crop.Turnip] > 0 ? Crop.Turnip : crackWith(w, gives !== 'chili');
  if (crop === null || shut.some((nest) => isCalled(w, nest))) return null;
  const team = [...w.players.values()].filter((q) => !q.absent);
  const ready = team.every((q) => !q.downed) && sum(w.stock) >= ARMED && secondsOfFood(w) >= CALM;
  if (nests === 'spare' && !ready) return null;
  const walk = (nest: Point): number => sum(team.map((q) => distance(q.mover, nest)));
  return { nest: shut.reduce((a, b) => (walk(b) < walk(a) ? b : a)), crop, team };
}

/** One of those that the Queen has laid, before it opens: whoever is closest goes. */
export function laidNest(w: World, p: Player, policy: Policy, noticed: readonly Enemy[]): Opening | null {
  const { broods, shoot, flames, gives } = policy;
  if (!broods || shoot === 'never') return null;
  const crop = crackWith(w, flames && gives !== 'chili');
  if (crop === null) return null;
  const nest = noticed.find((e) => isLaid(e) && e.burn === 0 && nearest(w, e) === p);
  return nest ? { nest, crop, team: [p] } : null;
}
