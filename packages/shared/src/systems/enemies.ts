import { DT } from '../config.ts';
import { CHILI_CONE, ENEMIES } from '../content/index.ts';
import { clampToArena } from '../movement.ts';
import type { World } from '../world.ts';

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
    if (e.burn > 0) {
      e.burn--;
      e.hp -= CHILI_CONE.burnPerSec * DT;
      if (e.hp <= 0) {
        w.killEnemy(e);
        continue;
      }
    }
    e.x += e.kx * DT;
    e.y += e.ky * DT;
    e.kx *= 0.8;
    e.ky *= 0.8;
    const def = ENEMIES[e.kind];
    def.think(w, e);
    if (!def.flies) clampToArena(e, 2);
  }
  // Separación: con el tope de 48 enemigos, O(n²) son ~1100 pares.
  const solid = list.filter((e) => {
    const { states, rooted } = ENEMIES[e.kind];
    return !rooted && !states[e.state].untouchable;
  });
  const radii = solid.map((e) => ENEMIES[e.kind].radius);
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const a = solid[i],
        b = solid[j];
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
  w.enemies = list.filter((e) => e.hp > 0);
}
