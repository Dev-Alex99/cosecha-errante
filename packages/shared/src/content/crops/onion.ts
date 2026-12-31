import { DT, sec } from '../../config.ts';
import type { Enemy } from '../../entities.ts';
import type { World } from '../../world.ts';
import { hypot } from '../../hypot.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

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
  stings: 12,
  lasts: sec(5),
  pace: 0.45,
  boss: 0.6,
  /** Whoever cries does not defend: each blow counts as so many, and its armour takes no more than `crust` from it. */
  exposes: 1.5,
  crust: 10,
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

/** How much somebody cries, for whoever looks: the last one is a boss that has run out of tears. */
export const Weeps = { No: 0, Less: 1, Yes: 2, Dry: 3 } as const;
export type Weeps = (typeof Weeps)[keyof typeof Weeps];
type Eyes = Pick<Enemy, 'crying' | 'wept'>;

export function weepsOf({ crying, wept }: Eyes): Weeps {
  if (wept > TEARS.tires) return Weeps.Dry;
  if (crying === 0) return Weeps.No;
  return wept > TEARS.tires / 2 ? Weeps.Less : Weeps.Yes;
}

/** What gets to somebody of a blow, with that armour. */
export const pierces = (damage: number, armour: number, { crying }: Pick<Enemy, 'crying'>): number =>
  crying === 0 ? damage - armour : damage * TEARS.exposes - Math.min(armour, TEARS.crust);

/** What is left of the speed of a boss. */
export const bossPace = ({ crying, wept }: Eyes): number =>
  crying === 0 ? 1 : TEARS.boss + (1 - TEARS.boss) * Math.min(1, wept / TEARS.tires);

/** Only once in the same tick, however many clouds it is in. A boss also tires, and in the end does not notice them. */
function sting(w: World, e: Enemy, by: number): void {
  if (e.crying === 2 || weepsOf(e) === Weeps.Dry) return;
  if (w.defOf(e).family === 'boss' && ++e.wept > TEARS.tires) {
    e.wept = TEARS.tires + TEARS.dries;
    return;
  }
  e.crying = 2;
  e.lastHitBy = by;
  e.hp -= TEARS.stings * DT;
  if (e.hp <= 0) w.killEnemy(e);
}

/** One tick less of it. */
export function dry(e: Enemy, tick: number): void {
  if (e.wept > TEARS.tires) {
    e.wept--;
    // As new.
    if (e.wept === TEARS.tires) e.wept = 0;
  } else if (e.wept > 0 && tick % TEARS.forgets === 0) e.wept--;
}

export const thrownOnion: ShotDef = {
  predicted: true,
  land(w, s) {
    for (const e of w.targets()) {
      // A nest has no eyes.
      if (w.defOf(e).family === 'nest') continue;
      const dx = e.x - s.x,
        dy = e.y - s.y;
      if (isInTears(s, e, w.defOf(e).radius)) w.hurtEnemy(e, s.damage, dx, dy, 0, s.owner);
    }
    const { tearTicks: life } = w.statsOf(s.owner);
    w.launch({ kind: Shot.Tears, owner: s.owner, x: s.x, y: s.y, vx: 0, vy: 0, life, damage: 0, hits: 1 });
  },
};

export const tears: ShotDef = {
  predicted: false,
  stays(w, s) {
    for (const e of w.targets()) {
      if (w.defOf(e).family !== 'nest' && isInTears(s, e)) sting(w, e, s.owner);
    }
  },
};

/** It always takes the same to land. */
function volley({ mover: { x, y } }: Shooter, { ax, ay }: { ax: number; ay: number }): Volley {
  const dx = ax - x,
    dy = ay - y,
    d = hypot(dx, dy) || 1;
  const v = Math.min(d, TEARS.range) / (TEARS.flight * DT);
  const { flight: life, damage } = TEARS;
  return [{ kind: Shot.Onion, x, y, vx: (dx / d) * v, vy: (dy / d) * v, life, damage, hits: 1 }];
}

export const onion: CropDef = {
  name: 'Cebolla',
  weapon: 'Llanto',
  grow: sec(24),
  ripe: sec(16),
  restless: sec(6),
  yield: 2,
  food: 6,
  effect: { weeps: { waters: 4, grows: sec(3), lasts: sec(4) } },
  start: 2,
  looted: false,
  awakened: Awakened.Onion,
  use(w, p, input) {
    for (const shot of volley(p, input)) w.launch({ owner: p.id, ...shot });
  },
  volley,
};
