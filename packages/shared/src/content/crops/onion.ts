import { DT, sec } from '../../config.ts';
import type { Enemy } from '../../entities.ts';
import type { PlayerStats } from '../../stats.ts';
import { hypot } from '../../hypot.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot, type ShotKind } from '../ids.ts';

/**
 * It breaks where the player aims, and whoever is there cries for a while. `pace`: what is left of their speed meanwhile;
 * `boss`, of that of a boss, who cries less and less: after `tires` ticks of it, however many clouds they come from, it
 * shakes its head and no tears do anything to it for `dries` more.
 */
export const TEARS = {
  range: 170,
  flight: 14,
  /** Half of what the tears take on the ground. */
  rx: 52,
  ry: 34,
  /** When it breaks, and in each second in the tears, which is what counts: it holds them there, and is no bomb. */
  damage: 10,
  stings: 9,
  lasts: sec(5),
  pace: 0.45,
  boss: 0.6,
  /** Whoever cries does not defend: each blow counts as so many, and its armour takes no more than `crust` from it. */
  exposes: 1.4,
  crust: 25,
  tires: sec(8),
  dries: sec(12),
  /** A boss that has not cried so much forgets one of those ticks for each of these without crying. */
  forgets: 3,
} as const;

interface Point {
  x: number;
  y: number;
}
export const isInTears = (s: Point, at: Point, margin = 0): boolean =>
  ((at.x - s.x) / (TEARS.rx + margin)) ** 2 + ((at.y - s.y) / (TEARS.ry + margin)) ** 2 < 1;

/** Of either kind. */
export const isCloud = (kind: ShotKind): boolean => kind === Shot.Tears || kind === Shot.WaterTears;

/** How much somebody cries, for whoever looks: the last one is a boss that has run out of tears. */
export const Weeps = { No: 0, Less: 1, Yes: 2, Dry: 3 } as const;
export type Weeps = (typeof Weeps)[keyof typeof Weeps];
type Eyes = Pick<Enemy, 'crying' | 'wept'>;

export function weepsOf({ crying, wept }: Eyes): Weeps {
  if (wept > TEARS.tires) return Weeps.Dry;
  if (crying === 0) return Weeps.No;
  return wept > TEARS.tires / 2 ? Weeps.Less : Weeps.Yes;
}

export const thrownOnion: ShotDef = { predicted: true, lands: true };
export const tears: ShotDef = { predicted: false, stays: true };
/** The usual ones, which also water. */
export const wateringTears: ShotDef = { predicted: false, stays: true };

/** It always takes the same to land. */
function volley(
  { mover: { x, y } }: Shooter,
  { ax, ay }: { ax: number; ay: number },
  { tearTicks: leaves }: PlayerStats,
): Volley {
  const dx = ax - x,
    dy = ay - y,
    d = hypot(dx, dy) || 1;
  const v = Math.min(d, TEARS.range) / (TEARS.flight * DT);
  const { flight: life, damage } = TEARS;
  return [{ kind: Shot.Onion, x, y, vx: (dx / d) * v, vy: (dy / d) * v, life, damage, hits: 1, leaves }];
}

export const onion: CropDef = {
  name: 'Cebolla',
  weapon: 'Llanto',
  grow: sec(24),
  ripe: sec(16),
  restless: sec(6),
  yield: 2,
  food: 7,
  effect: { weeps: { waters: 4, grows: sec(3), lasts: sec(4) } },
  start: 2,
  looted: false,
  awakened: Awakened.Onion,
  volley,
};
