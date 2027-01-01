import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Boss, Crop, World, decodeSnapshot, encodeSnapshot } from '@ce/shared';
import './all-cards.ts';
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
  w.enemies = [];
  see();
  expect(isLow()).toEqual([true, false, false]);
});
