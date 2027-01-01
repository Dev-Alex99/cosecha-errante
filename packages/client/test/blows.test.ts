import { beforeEach, expect, it, vi } from 'vitest';
import { Biome, Btn, BUILDINGS, Building, Crop, EnemyKind, Ev, Leg, RUINS, withRelic } from '@ce/shared';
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

it('la interfaz sabe lo que entrega en el pueblo quien mira, que su pantalla predice, y cada mordisco al corazón', () => {
  const { host, game, controls, told, deliver } = table();
  game.welcome(0, 2);
  deliver(20);
  const w = host.world,
    given = BUILDINGS[Building.Granary].levels[0].needs;
  // Of its first level only the relic is missing.
  const works = { [Building.Granary]: { level: 0, given: Object.values(given), relic: false } };
  Object.assign(w, {
    leg: Leg.Village,
    night: false,
    enemies: [],
    village: withRelic({ ...RUINS, works }, Biome.Forest),
  });
  Object.assign(w.players.get(0)!.mover, BUILDINGS[Building.Granary].at);
  deliver(20);
  told.length = 0;
  controls.buttons = Btn.Interact;
  deliver(3);
  controls.buttons = 0;
  deliver(20);
  expect(told.filter((type) => type === Ev.Relic || type === Ev.Built)).toEqual([Ev.Relic, Ev.Built]);
  w.emit(Ev.HeartHurt, 0, 0, 0);
  deliver(20);
  expect(told).toContain(Ev.HeartHurt);
});
