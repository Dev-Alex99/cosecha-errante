import { beforeEach, expect, it, vi } from 'vitest';
import { Crop, EnemyKind, Ev } from '@ce/shared';
import { table } from './table.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, prepare() {}, listenFrom() {} }));

beforeEach(() => vi.stubGlobal('document', { hidden: false }));

it('cada golpe lo acusa quien lo recibe, y la pantalla solo tiembla con los propios', () => {
  const { host, game, struck, deliver } = table();
  game.welcome(0, 2);
  deliver(20);
  const w = host.world;
  const lands = (...events: { type: number; a: number; target: number }[]): string[] => {
    struck.length = 0;
    for (const event of events) w.events.push({ x: 0, y: 0, ...event } as (typeof w.events)[number]);
    deliver(20);
    return [...struck];
  };
  expect(lands({ type: Ev.PlayerHurt, a: 1, target: 0 })).toEqual(['player 1']);
  expect(lands({ type: Ev.PlayerHurt, a: 0, target: 0 })).toEqual(['player 0', 'shake']);
  expect(lands({ type: Ev.Hit, a: 5, target: EnemyKind.Tick })).toEqual([`enemy ${EnemyKind.Tick}`]);
  // It did nothing to it. And what is picked up is not a blow.
  expect(lands({ type: Ev.Hit, a: 0, target: EnemyKind.Tick })).toEqual([]);
  expect(lands({ type: Ev.Pickup, a: Crop.Chili, target: 0 })).toEqual([]);
});
