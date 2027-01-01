import { DT, sec } from '../../config.ts';
import { NO_OWNER, type Projectile } from '../../entities.ts';
import { hypot, isWithin } from '../../hypot.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

/**
 * It falls where the player aims and sticks in the ground, lit from within. The parasites that are closer than `reach` go and
 * bite it, whatever they were doing, until there is nothing left: its time is its life, and each bite takes `bite` ticks of it.
 * What bosses do with it is in their files: they notice it from as far as `calls`.
 */
export const DECOY = {
  range: 170,
  flight: 14,
  lasts: sec(6),
  reach: 90,
  calls: 150,
  bite: 20,
  radius: 8,
  /** A nest this close lets out what it has inside. */
  opens: 50,
  /** Ticks that a boss goes after them, and then those that it does not fall for any. */
  tempts: sec(9),
  wary: sec(12),
} as const;

/**
 * What it does to whoever bites it, or the heart of a beast that has eaten one, and the push with which it lets go. At the
 * heart, bosses do not notice.
 */
export const BRISTLES = { damage: 20, knock: 220 } as const;

/** It sticks where it falls. */
const stick: NonNullable<ShotDef['land']> = (w, { owner, x, y }) =>
  w.launch({ kind: Shot.Decoy, owner, x, y, vx: 0, vy: 0, life: DECOY.lasts, damage: 0, hits: 1 });
export const thrownTurnip: ShotDef = { predicted: true, land: stick };

const isSpat = ({ kind, owner }: Projectile): boolean => kind === Shot.Spit && owner === NO_OWNER;

/** What those bites leave of it. */
export const gnaw = (lure: Projectile, bites = 1): void =>
  void (lure.life = Math.max(0, lure.life - bites * DECOY.bite));

/** What a wasp spits at it stays in it. */
const catchSpit: NonNullable<ShotDef['stays']> = (w, s) => {
  const caught = w.projectiles.filter((o) => isSpat(o) && isWithin(o.x - s.x, o.y - s.y, DECOY.radius + 3));
  if (caught.length === 0) return;
  w.projectiles = w.projectiles.filter((o) => !caught.includes(o));
  gnaw(s, caught.length);
};
export const decoy: ShotDef = { predicted: false, stays: catchSpit };

/** It always takes the same to land. */
function volley({ mover: { x, y } }: Shooter, { ax, ay }: { ax: number; ay: number }): Volley {
  const dx = ax - x,
    dy = ay - y,
    d = hypot(dx, dy) || 1;
  const v = Math.min(d, DECOY.range) / (DECOY.flight * DT);
  return [{ kind: Shot.Turnip, x, y, vx: (dx / d) * v, vy: (dy / d) * v, life: DECOY.flight, damage: 0, hits: 1 }];
}

export const turnip: CropDef = {
  name: 'Nabo',
  weapon: 'Señuelo',
  grow: sec(22),
  ripe: sec(9),
  ripeAtLeast: sec(7),
  restless: sec(6),
  yield: 3,
  food: 6,
  effect: { bristles: sec(8) },
  start: 2,
  looted: false,
  awakened: Awakened.Turnip,
  use(w, p, input) {
    for (const shot of volley(p, input)) w.launch({ owner: p.id, ...shot });
  },
  volley,
};
