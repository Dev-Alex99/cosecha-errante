import { beforeEach, expect, it, vi } from 'vitest';
import { shutEyes, sleepFor } from '../src/asleep.ts';
import { Living } from '../src/growth/living.ts';
import { Title } from '../src/growth/title.ts';
import { Fake } from './fake.ts';
import { Pixels } from './interface.ts';

/** Of the page, for each one of its own. */
let pixel: number;
beforeEach(() => {
  const dark = Object.assign(new Fake(), { checkVisibility: () => true });
  vi.stubGlobal('document', { querySelector: () => dark, createElement: (tag: string) => new Fake(tag) });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  pixel = 2;
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => `${pixel}px` }));
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  return () => {
    shutEyes(false);
    sleepFor(0);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  };
});

it('el título espera a que haya tierra, y si cambia la ventana solo cambia de tamaño', () => {
  const title = new Title(new Fake() as unknown as HTMLElement),
    turn = vi.spyOn(Living.prototype, 'turn');
  sleepFor(700);
  expect(title.show('Día 4')).toBe(true);
  const [on, lasts, late] = turn.mock.lastCall!;
  expect([on, late]).toEqual([true, 0.7]);
  title.show('Día 4');
  expect(turn).toHaveBeenCalledOnce();
  vi.stubGlobal('innerWidth', 1480);
  title.show('Día 4');
  expect(turn).toHaveBeenCalledTimes(2);
  expect(turn.mock.lastCall![1]).toBeLessThan(lasts! / 10);
  expect(turn.mock.lastCall![2]).toBe(0);
});

it('si crece la interfaz, las mismas letras ocupan lo mismo de la ventana, y dejan más sitio a las esquinas', () => {
  const box = new Fake(),
    title = new Title(box as unknown as HTMLElement);
  /** How wide it is in that window, in px. */
  const wide = (width: number, height: number, px: number): number => {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
    pixel = px;
    return title.show('Cae la noche') ? box.children[0].width * px : 0;
  };
  const before = wide(1280, 720, 2);
  expect(wide(1920, 1080, 3) / before).toBeCloseTo(1.5, 1);
  // First the window, and its pixels later: they are made again.
  expect(wide(1920, 1080, 2)).toBeGreaterThan(0);
  expect(wide(1920, 1080, 3) / before).toBeCloseTo(1.5, 1);
  // Between two corners half as large again there is no room where there was between two as they were.
  const narrow = 2 * 205 + 320;
  expect(wide(narrow, 720, 2)).toBeGreaterThan(0);
  expect(wide(narrow, 720, 3)).toBe(0);
});
