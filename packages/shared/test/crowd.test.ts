import { describe, expect, it } from 'vitest';
import { strikeAround } from '../src/content/enemies/moves.ts';
import { stepEnemies } from '../src/systems/enemies.ts';
import { ENEMIES, EnemyKind, NO_OWNER, World, type Enemy } from '../src/index.ts';

function field(): World {
  const w = new World(7);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  return w;
}
const at = (w: World, kind: EnemyKind, x: number, y: number): Enemy => w.spawnEnemy(kind, x, y, true)!;
const apart = (a: Enemy, b: Enemy): number => Math.hypot(a.x - b.x, a.y - b.y);

describe('enemies that are too close', () => {
  it('push each other until they no longer overlap', () => {
    const w = field();
    const [a, b] = [at(w, EnemyKind.Tick, 200, 0), at(w, EnemyKind.Tick, 200, 2)];
    for (let i = 0; i < 20; i++) stepEnemies(w);
    expect(apart(a, b)).toBeGreaterThan(1.6 * ENEMIES[EnemyKind.Tick].radius);
  });

  it('are not pushed by what cannot move, nor by what nothing can touch', () => {
    const alone = field();
    const free = at(alone, EnemyKind.Tick, 200, 0);
    const w = field();
    const [nest, tick, buried] = [
      at(w, EnemyKind.Nest, 200, 3),
      at(w, EnemyKind.Tick, 200, 0),
      at(w, EnemyKind.Nest, 200, -3),
    ];
    buried.state = 'open';
    stepEnemies(alone);
    stepEnemies(w);
    expect([tick.x, tick.y]).toEqual([free.x, free.y]);
    expect([nest.x, nest.y, buried.x, buried.y]).toEqual([200, 3, 200, -3]);
  });
});

describe('a blow', () => {
  it('that comes from nowhere pushes nobody', () => {
    const w = field();
    const tick = at(w, EnemyKind.Tick, 200, 0);
    w.hurtEnemy(tick, 1, 0, 0, 50, NO_OWNER);
    expect([tick.kx, tick.ky]).toEqual([0, 0]);
  });

  it('of an awakened plant tramples the parasites it reaches, and no other', () => {
    const w = field();
    const plant = at(w, EnemyKind.Pumpkin, 200, 0);
    const reach = 30 + ENEMIES[EnemyKind.Tick].radius;
    const [near, far] = [at(w, EnemyKind.Tick, 200, reach - 1), at(w, EnemyKind.Tick, 200, -reach - 1)];
    strikeAround(w, plant, 0, { radius: 30, damage: 1 });
    expect([near, far].map((e) => e.maxHp - e.hp)).toEqual([1, 0]);
  });
});
