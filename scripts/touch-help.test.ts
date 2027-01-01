import { expect, it } from 'vitest';
import { Fingers } from '../packages/client/src/touch/fingers.ts';
import { nearest } from '../packages/client/src/touch/nearest.ts';
import { Btn, CROPS, DT, EnemyKind, PEBBLE, World, type CropKind } from '../packages/shared/src/index.ts';
import { Thumbs, nearestInReach } from '../packages/shared/test/thumbs.ts';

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

it('what a touch does is the same for both, also with nobody within reach and before they have ever aimed', () => {
  const w = new World(5),
    random = () => w.random();
  const seen = { kept: 0, blind: 0, aimed: 0 };
  for (let game = 0; game < 60; game++) {
    const thumbs = new Thumbs('taps');
    let to: { x: number; y: number } | null = null;
    const fingers = new Fingers({ nearest: () => to, lands: () => random() < 0.5, refuse: () => {} });
    const walker = { x: 0, y: 0 };
    fingers.down(1, 'walk', 0, 0);
    for (let i = 0; i < 12; i++) {
      w.enemies = [];
      if (random() < 0.4) w.spawnEnemy(EnemyKind.Tick, (random() - 0.5) * 500, (random() - 0.5) * 300);
      const { enemies } = w,
        me = { x: 0, y: 0 },
        crop = Math.floor(random() * CROPS.length) as CropKind,
        weapon = random() < 0.5 ? 'fire' : 'use',
        angle = random() * 2 * Math.PI;
      to = nearestInReach(enemies, weapon === 'fire' ? PEBBLE.speed * PEBBLE.life * DT : CROPS[crop].reach.range, me);
      Object.assign(walker, { x: walker.x + Math.cos(angle) * 300, y: walker.y + Math.sin(angle) * 300 });
      fingers.move(1, walker.x, walker.y);
      const ofGame = { mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop };
      fingers.down(2, weapon, 700, 300);
      fingers.up(2);
      fingers.add(ofGame, me);
      const ofBot = { ...ofGame, ax: 0, ay: 0, seq: i, buttons: weapon === 'fire' ? Btn.Fire : Btn.Use };
      thumbs.put(i * 10, me, enemies, ofBot);
      expect(ofBot.buttons).toBe(ofGame.buttons);
      if (ofGame.buttons === 0) {
        seen.kept++;
        continue;
      }
      seen[to ? 'aimed' : 'blind']++;
      const apart = Math.atan2(ofBot.ay, ofBot.ax) - Math.atan2(ofGame.ay, ofGame.ax);
      expect(Math.cos(apart)).toBeGreaterThan(0.99);
    }
  }
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(40);
});
