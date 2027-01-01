import {
  Biome,
  Crop,
  EMBER,
  ENEMIES,
  EnemyKind,
  Leg,
  Shot,
  armourOf,
  isInLava,
  sec,
  type CropKind,
  type Enemy,
  type Projectile,
  type World,
} from '../src/index.ts';

// What the bots know of the Rescoldo and its lava.

type Point = Record<'x' | 'y', number>;

export const isEmber = ({ kind }: Enemy): boolean => kind === EnemyKind.EmberColossus;
/** Whether whatever is not fire bounces off it now. */
export const isShut = (e: Enemy): boolean => isEmber(e) && armourOf(ENEMIES[e.kind], e.state) > 100;
/** Whether a flame would get its crust red hot. */
export const isCold = (e: Enemy): boolean => isEmber(e) && ['walk', 'raise', 'slam', 'gape', 'bite'].includes(e.state);
/** Flames that its crust still takes: one for each plate. */
const PLATES = 3;
export const hasCrust = (e: Enemy): boolean => isEmber(e) && e.brood < PLATES;
/** Of the chilli of the team, how much is for it: all that it takes, since the beast lies down in its land. */
export function flamesFor(w: World): number {
  const e = w.enemies.find(isEmber);
  if (e) return Math.max(0, PLATES - e.brood);
  return w.biome === Biome.Volcano && (w.leg === Leg.Pass || w.leg === Leg.LastNight) ? PLATES : 0;
}
export const isRed = (e: Enemy): boolean => isEmber(e) && e.state === 'glow';

/** What is left of the plate that would come off now. */
const plateOf = (e: Enemy): number => e.hp - (EMBER.steps[e.brood] ?? 0) * e.maxHp;
/** What a crop does to it besides its damage: the flame opens the way for the rest, and the pumpkin takes a plate off. */
export function opens(e: Enemy, crop: CropKind): number {
  if (crop === Crop.Chili && isCold(e)) return plateOf(e);
  if (crop === Crop.Pumpkin && isRed(e)) return Math.max(0, plateOf(e) - 70);
  return 0;
}

/** How far from it is safe when it is that far: more than that, or less if it is closer to the inside of a ring. */
export function refugeOf({ state }: Enemy, d: number): number {
  const [first, second, third] = EMBER.chain;
  if (state === 'raise' || state === 'heave') return EMBER.slam + 14;
  if (state === 'first') return first + 12;
  const [from, to] = state === 'second' ? [first, second] : state === 'third' ? [second, third] : [0, 0];
  if (to > 0) return d < (from + to) / 2 ? (d < from - 4 ? d : from - 8) : to + 8;
  return EMBER.near + 4;
}

/** The lava there, or the ground that swells to let it out. */
export const lavaAt = (w: World, at: Point, margin = 0): Projectile | undefined =>
  w.projectiles.find(({ kind, x, y }) => (kind === Shot.Lava || kind === Shot.Swell) && isInLava(at, x, y, margin));
/** Whether there is no time left to do anything there. */
export const burns = ({ kind, life }: Projectile, left = sec(0.8)): boolean =>
  kind === Shot.Lava || kind === Shot.Sob || life < left;
/** Out of the lava, by the shortest way. */
export const outOf = (s: Point, me: Point): Point => ({
  x: me.x + (me.x - s.x) * 0.6,
  y: me.y + (Math.abs(s.y) > 90 ? -Math.sign(s.y) : me.y < s.y ? -1 : 1) * 60,
});

/** The two of the Rescoldo whose blow has a safe place inside. */
export const isRing = (state: string): boolean => state === 'second' || state === 'third';
