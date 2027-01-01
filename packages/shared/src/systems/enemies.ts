import { DT } from '../config.ts';
import { CHILI_CONE, ENEMIES, SLOW_FIRE } from '../content/index.ts';
import { MINDS } from '../content/minds/index.ts';
import { dry } from '../content/minds/onion.ts';
import { clampToArena } from '../movement.ts';
import { hypot } from '../hypot.ts';
import type { Enemy } from '../entities.ts';
import type { World } from '../world.ts';

/**
 * Slow fire goes from one to another when they touch, for as long as it had left: it ends for all of them at once. A nest
 * is broken by whoever goes for it, and not by those that come out of it.
 */
function spread(w: World, from: Enemy): void {
  for (const e of w.targets()) {
    const { radius, family } = ENEMIES[e.kind];
    if (e.burn > 0 || family === 'nest') continue;
    if (hypot(e.x - from.x, e.y - from.y) > ENEMIES[from.kind].radius + radius + SLOW_FIRE.reach) continue;
    Object.assign(e, { burn: from.burn, embers: true, lastHitBy: from.lastHitBy });
  }
}

/** Nobody starts a blow with their eyes full of tears, but for a boss. */
function cry(e: Enemy): void {
  e.crying--;
  if (ENEMIES[e.kind].family !== 'boss') e.cooldown = Math.max(1, e.cooldown);
}

export function stepEnemies(w: World): void {
  const list = w.enemies;
  // Not those born on the way: like what falls or is shot, they wait for the next tick.
  const count = list.length;
  for (let i = 0; i < count; i++) {
    const e = list[i];
    if (e.hp <= 0) continue;
    e.age++;
    if (e.cooldown > 0) e.cooldown--;
    if (e.hurt > 0) e.hurt--;
    if (e.crying > 0) cry(e);
    else if (e.wept > 0) dry(e, w.tick);
    if (e.burn > 0) {
      e.burn--;
      e.hp -= CHILI_CONE.burnPerSec * DT;
      if (e.hp <= 0) {
        w.killEnemy(e);
        continue;
      }
      if (e.embers && e.burn % SLOW_FIRE.every === 0 && e.burn > 0) spread(w, e);
    }
    e.x += e.kx * DT;
    e.y += e.ky * DT;
    e.kx *= 0.8;
    e.ky *= 0.8;
    MINDS[e.kind].think(w, e);
    if (!ENEMIES[e.kind].flies) clampToArena(e, 2);
  }
  // Separación: con el tope de 48 enemigos, O(n²) son ~1100 pares.
  const solid: Enemy[] = [],
    radii: number[] = [];
  let dead = false;
  for (const e of list) {
    if (e.hp <= 0) dead = true;
    const { states, rooted, radius } = ENEMIES[e.kind];
    if (rooted || states[e.state].untouchable) continue;
    solid.push(e);
    radii.push(radius);
  }
  for (let i = 0; i < solid.length; i++) {
    const a = solid[i];
    for (let j = i + 1; j < solid.length; j++) {
      const b = solid[j];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const min = radii[i] + radii[j];
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2),
        push = ((min - d) / d) * 0.25;
      a.x -= dx * push;
      a.y -= dy * push;
      b.x += dx * push;
      b.y += dy * push;
    }
  }
  if (dead) w.enemies = list.filter((e) => e.hp > 0);
}
