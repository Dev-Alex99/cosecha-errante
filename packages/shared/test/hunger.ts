import {
  BEAST,
  Crop,
  EnemyKind,
  HUNGER,
  LANTERNS,
  Shot,
  isInFrost,
  type CropKind,
  type Enemy,
  type Player,
  type PlayerInput,
  type Projectile,
  type World,
} from '../src/index.ts';
import { hypot } from '../src/hypot.ts';
import { go } from './ground.ts';

// What the bots know of the White Hunger and its ice.

type Point = Record<'x' | 'y', number>;

/** How much farther away than it is a plot under the ice looks. */
export const THAW = 45;

export const isHunger = ({ kind }: Enemy): boolean => kind === EnemyKind.WhiteHunger;
/** Whether it is in the snow, where only a flame finds it. */
export const isHidden = (e: Enemy): boolean => isHunger(e) && e.state === 'stalk';
/** Whether a blow would cut its breath short. */
const isBreathing = ({ state }: Enemy): boolean => state === 'inhale' || state === 'crave';

/** What a crop does to it besides its damage: it saves a bed or half the store, or gets it out of the snow. */
export const spares = (e: Enemy, crop: CropKind): number =>
  isBreathing(e) ? (crop === Crop.Corn ? 0 : 45) : isHidden(e) && crop === Crop.Chili ? 60 : 0;

/** How far from it is safe. Nobody runs away from what they cannot see. */
export const clearOf = ({ state }: Enemy): number =>
  state === 'stalk' ? 0 : state === 'rear' || state === 'loom' || state === 'lash' ? HUNGER.slam + 14 : HUNGER.near + 4;

/** The ground there is about to freeze. */
export const frostAt = (w: World, at: Point): Projectile | undefined =>
  w.projectiles.find(({ kind, x, y }) => kind === Shot.Frost && isInFrost(at, x, y));

/** Whether a meal of the beast would melt something in the store, and none of it would be wasted. */
export const isWarming = (w: World): boolean => w.iced.some((units) => units > 0) && w.food < BEAST.foodMax - 8;

/** The closest lantern that is still lit, for whoever it follows in the snow. */
function lightFor(w: World, { id, mover }: Player): Point | null {
  if (!w.enemies.some((e) => isHidden(e) && e.dy === id + 1)) return null;
  let best = null,
    most = 200;
  for (const [i, at] of LANTERNS.entries()) {
    const d = hypot(at.x - mover.x, at.y - mover.y);
    if (d >= most || w.dimmed.includes(i)) continue;
    [best, most] = [at, d];
  }
  return best;
}

/** Whoever it follows in the snow waits for it where the light will find it. */
export function shelter(w: World, p: Player, input: PlayerInput): boolean {
  const light = lightFor(w, p);
  return light !== null && !go(p.mover, light, 24, input);
}
