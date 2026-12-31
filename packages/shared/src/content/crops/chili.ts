import { sec } from '../../config.ts';
import { angleDiff } from '../../movement.ts';
import { heightTo, type CropDef } from '../defs.ts';
import { warm } from '../enemies/hunger-ice.ts';
import { Awakened } from '../ids.ts';
import { hypot } from '../../hypot.ts';

export const CHILI_CONE = { range: 80, halfAngle: 0.5, damage: 20, burnTicks: sec(2), burnPerSec: 9 } as const;
/**
 * Of slow fire: every so many ticks whoever burns sets on fire those that are that near, and for how long before it goes
 * out everybody sees it fade.
 */
export const SLOW_FIRE = { every: 5, reach: 4, fades: sec(2) } as const;

export const chili: CropDef = {
  name: 'Chile',
  weapon: 'Llamarada',
  grow: sec(26),
  ripe: sec(15),
  restless: sec(6),
  yield: 2,
  food: 4,
  effect: { haste: sec(4) },
  start: 3,
  looted: true,
  awakened: Awakened.Chili,
  use(w, p) {
    const { x, y } = p.mover,
      { burnTicks, flameDamage } = w.statsOf(p.id),
      slow = flameDamage < CHILI_CONE.damage;
    const ahead = (dx: number, dy: number): boolean =>
      Math.abs(angleDiff(Math.atan2(dy, dx), p.aim)) <= CHILI_CONE.halfAngle;
    warm(w, x, y, p.aim, CHILI_CONE.range, CHILI_CONE.halfAngle);
    for (const e of w.targets()) {
      const def = w.defOf(e),
        r = def.radius;
      const dx = e.x - x,
        dy = heightTo(def, e.y - y),
        d = hypot(dx, dy);
      if (d > CHILI_CONE.range + r) continue;
      // From so near it burns in any direction, but only its feet: up her body, somebody tall is as big as the flame.
      if (hypot(dx, e.y - y) > r + 8 && !ahead(dx, dy) && !ahead(dx, e.y - y)) continue;
      // Another flame may have set it on fire for longer. Slow fire lasts in a nest no more than the usual one.
      const ticks = def.family === 'nest' && slow ? CHILI_CONE.burnTicks : burnTicks;
      if (ticks >= e.burn) Object.assign(e, { burn: ticks, embers: slow });
      w.hurtEnemy(e, flameDamage, dx, dy, 60, p.id);
    }
  },
};
