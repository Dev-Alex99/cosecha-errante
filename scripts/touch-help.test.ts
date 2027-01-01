import { expect, it } from 'vitest';
import { nearest } from '../packages/client/src/touch/nearest.ts';
import { CROPS, DT, EnemyKind, PEBBLE, World, type CropKind } from '../packages/shared/src/index.ts';
import { nearestInReach } from '../packages/shared/test/thumbs.ts';

it('the bot that only touches the buttons is helped as the game helps, and no more', () => {
  const w = new World(3),
    random = () => w.random(),
    kinds = Object.values(EnemyKind),
    around = (half: number) => (random() - 0.5) * 2 * half;
  let found = 0;
  for (let i = 0; i < 400; i++) {
    w.enemies = [];
    for (let n = 1 + Math.floor(random() * 6); n > 0; n--) {
      const e = w.spawnEnemy(kinds[Math.floor(random() * kinds.length)], around(260), around(160));
      if (e && random() < 0.1) e.hp = 0;
    }
    const { enemies } = w;
    const snapshot = { enemies: new Map(enemies.map((e) => [e.id, e])) } as unknown as Parameters<typeof nearest>[0];
    const me = { x: around(200), y: around(120) },
      crop = Math.floor(random() * CROPS.length) as CropKind;
    for (const [weapon, range] of [
      ['fire', PEBBLE.speed * PEBBLE.life * DT],
      ['use', CROPS[crop].reach.range],
    ] as const) {
      const chosen = nearest(snapshot, weapon, crop, me);
      expect(nearestInReach(enemies, range, me)).toBe(chosen);
      found += Number(chosen !== null);
    }
  }
  expect(found).toBeGreaterThan(300);
});
