import { DT, sec } from '../../config.ts';
import { hypot } from '../../hypot.ts';
import type { CropDef, Shooter, ShotDef, Volley } from '../defs.ts';
import { Awakened, Shot } from '../ids.ts';

/**
 * It breaks where the player aims, and whoever is there cries for a while. `pace`: what is left of their speed meanwhile;
 * `boss`, of that of a boss, who besides wears the tears out: each tick in them takes one more from what they last for every
 * `bears` ticks that it has already cried.
 */
export const TEARS = {
  range: 170,
  flight: 14,
  /** Half of what the tears take on the ground. */
  rx: 52,
  ry: 34,
  /** Less than what a nest shrugs off. */
  damage: 10,
  lasts: sec(5),
  pace: 0.45,
  boss: 0.6,
  bears: sec(3),
  /** It forgets one of those ticks for each of these without crying. */
  forgets: 3,
} as const;

interface Point {
  x: number;
  y: number;
}
export const isInTears = (s: Point, at: Point, margin = 0): boolean =>
  ((at.x - s.x) / (TEARS.rx + margin)) ** 2 + ((at.y - s.y) / (TEARS.ry + margin)) ** 2 < 1;

export const thrownOnion: ShotDef = {
  predicted: true,
  land(w, s) {
    for (const e of w.targets()) {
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
      const { family } = w.defOf(e);
      if (family === 'nest' || !isInTears(s, e)) continue;
      if (family === 'boss') {
        s.life = Math.max(0, s.life - Math.floor(e.wept / TEARS.bears));
        // Only once in each tick, however many clouds it is in.
        if (e.crying < 2) e.wept++;
      }
      e.crying = 2;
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
  food: 4,
  effect: { weeps: { waters: 4, grows: sec(3) } },
  start: 2,
  looted: false,
  awakened: Awakened.Onion,
  use(w, p, input) {
    for (const shot of volley(p, input)) w.launch({ owner: p.id, ...shot });
  },
  volley,
};
