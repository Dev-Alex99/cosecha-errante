import type { Player } from '../../entities.ts';
import { hypot } from '../../hypot.ts';
import { angleDiff } from '../../movement.ts';
import type { World } from '../../world.ts';
import { CHILI_CONE } from '../crops/chili.ts';
import { heightTo } from '../defs.ts';
import { warm } from './hunger-ice.ts';

/** A flame ahead of whoever uses it. */
export function flame(w: World, p: Player): void {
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
}
