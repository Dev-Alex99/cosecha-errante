import { afterEach, expect, it, vi } from 'vitest';
import { Biome, Leg, Phase, RUINS } from '@ce/shared';
import { JourneyMap } from '../src/growth/map.ts';
import { ALL, recall } from '../src/learnt.ts';
import { Fake } from './fake.ts';
import { Pixels } from './interface.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('con los dedos el mapa no sale en el pueblo, donde taparía las ruinas, y por el camino sí', () => {
  vi.useFakeTimers();
  recall(ALL);
  const body = new Fake();
  const page = new Map<string, Fake>();
  vi.stubGlobal('document', {
    querySelector: (sel: string) => page.get(sel) ?? page.set(sel, new Fake()).get(sel),
    createElement: (tag: string) => new Fake(tag),
    documentElement: new Fake(),
    body,
  });
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '2px' }));
  const comes = (leg: Leg): boolean => {
    const map = new JourneyMap(new Fake() as unknown as HTMLElement),
      lands = [Biome.Forest, Biome.Ice, Biome.Volcano],
      at = { phase: Phase.Playing, lands, stretch: 1, village: RUINS, leg, progress: 0, clock: 0 };
    map.see(at, at);
    return map.cross();
  };
  expect([Leg.Village, Leg.Road].map(comes)).toEqual([true, true]);
  body.classList.add('touch');
  expect([Leg.Village, Leg.Road].map(comes)).toEqual([false, true]);
});
