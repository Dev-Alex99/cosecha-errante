import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Boss, Crop, Leg, TICK_RATE, World, decodeSnapshot, encodeSnapshot } from '@ce/shared';
import './all-cards.ts';
import { isAsleep, shutEyes } from '../src/asleep.ts';
import { Edges } from '../src/edges.ts';
import { growAll } from '../src/growth/living.ts';
import { Reign } from '../src/reign.ts';
import { Veil } from '../src/veil.ts';
import { Fake } from './fake.ts';
import { Pixels, hudOn } from './interface.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

beforeEach(() => {
  const page = new Map<string, Fake>();
  const querySelector = (sel: string): Fake => page.get(sel) ?? page.set(sel, new Fake()).get(sel)!;
  const createElement = (tag: string): Fake => new Fake(tag);
  vi.stubGlobal('document', { querySelector, createElement, documentElement: new Fake() });
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.useFakeTimers();
  vi.stubGlobal('window', { setTimeout });
});
afterEach(() => {
  shutEyes(false);
  growAll(9);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('la vida del jefe y lo que se dice en los bordes, desde que llega su parte', () => {
  // Where things are on the page is for the real one: scripts/live/reign.ts.
  vi.spyOn(Veil.prototype, 'update').mockReturnValue();
  const hud = hudOn();
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const see = (): void => hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, '', false, 10);
  const done: string[] = [];
  let looks = 0;
  const Reign = class {
    see(_: unknown, word: string): void {
      done.push(`see ${word}`);
    }
    begin(): void {
      done.push('begin reign');
    }
  };
  const Edges = class {
    step(): void {
      done.push('step');
    }
    warn(fronts: unknown[]): void {
      done.push(`warn ${fronts.length}`);
    }
    begin(): void {
      done.push('begin edges');
    }
    look(): void {
      looks++;
    }
    hold(on: boolean): void {
      done.push(`hold ${on}`);
    }
  };
  const isLow = (): boolean[] => {
    hud.begin();
    hud.clear({} as never, {} as never);
    hud.banner('Las piedras rebotan', 2);
    see();
    const { classList } = document.querySelector('#banner')!;
    return ['show', 'low', 'tip'].map((name) => classList.contains(name));
  };
  w.spawnEnemy(Boss.NestQueen, 0, 0);
  see();
  expect(hud.warn([])).toBe(false);
  expect(isLow()).toEqual([true, false, false]);
  hud.addBane({ Reign, Edges } as never);
  done.length = 0;
  expect(hud.warn([{ x: 0, y: 0, side: 'up' }])).toBe(true);
  see();
  expect(isLow()).toEqual([true, true, true]);
  expect(done).toEqual(['warn 1', 'see ', 'begin reign', 'begin edges', 'step', 'see ']);
  hud.hold(true);
  hud.hold(false);
  expect(done.slice(-2)).toEqual(['hold true', 'hold false']);
  // Each time that something of the interface has another place, and not in every frame.
  looks = 0;
  hud.moved();
  hud.clear({} as never, {} as never);
  expect(looks).toBe(1);
  w.enemies = [];
  see();
  expect(isLow()).toEqual([true, false, false]);
});

it('a la tierra nueva no llegan ni la raíz del jefe, ni las hojas de los bordes, ni el consejo del pie, ni saliendo lo antes posible', () => {
  vi.spyOn(Veil.prototype, 'update').mockReturnValue();
  const { querySelector } = document as unknown as { querySelector: (sel: string) => Fake };
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  Object.assign(document, {
    body: new Fake(),
    querySelectorAll: () => [],
    createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ width: 200 }) }),
  });
  Object.assign(querySelector('#beast'), { getBoundingClientRect: () => ({ right: 240, width: 224 }) });
  Object.assign(querySelector('#trip'), { getBoundingClientRect: () => ({ left: 980 }) });
  Object.assign(querySelector('#asleep'), { checkVisibility: () => false });
  const hud = hudOn();
  hud.addBane({ Reign, Edges });
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const nobody = { players: [], enemies: new Map(), shots: new Map(), pickups: new Map(), plots: [] };
  const see = (): void => {
    vi.advanceTimersByTime(1000 / TICK_RATE);
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, '', false, 10);
    hud.clear({ me: 0, x: 0, y: 0, b: nobody } as never, { x: -320, y: -180, scale: 2 });
  };
  const bane = querySelector('#bane'),
    banner = querySelector('#banner'),
    fronts = querySelector('#hud').children[0];
  const left = (): unknown[] => [
    bane.classList.contains('on'),
    bane.children.filter(({ tag }) => tag === 'div').length,
    fronts.children.length,
    banner.classList.contains('show') && banner.classList.contains('low'),
  ];

  Object.assign(w, { leg: Leg.LastNight, night: true });
  w.enemies = [];
  w.spawnEnemy(Boss.EmberColossus, 0, 0);
  for (let i = 0; i < TICK_RATE; i++, w.tick++) see();
  // All of it just before it falls.
  hud.warn([{ x: 300, y: 0, side: 'right' }]);
  hud.banner('Las piedras rebotan', 60);
  see();
  expect(left()).toEqual([true, 1, 1, true]);

  // It falls, and whoever plays wants to go on as soon as the beast lies down.
  Object.assign(w, { leg: Leg.Descent, night: false, clock: 0, distance: 0, enemies: [] });
  see();
  expect(left()).toEqual([true, 1, 1, true]);
  let ticks = 0;
  for (; !isAsleep() && ticks < 60 * TICK_RATE; ticks++) {
    w.setReady(0, true);
    w.step();
    see();
  }
  expect(ticks).toBeLessThan(15 * TICK_RATE);
  expect(left().slice(0, 3)).toEqual([false, 0, 0]);
  for (; isAsleep() && ticks < 60 * TICK_RATE; ticks++) {
    w.step();
    see();
  }
  expect(w.leg).toBe(Leg.Road);
  expect(left()).toEqual([false, 0, 0, false]);
});
