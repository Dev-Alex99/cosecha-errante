import { beforeEach, expect, it, vi } from 'vitest';
import { shutEyes, sleepFor } from '../src/asleep.ts';
import { Living } from '../src/growth/living.ts';
import { Title } from '../src/growth/title.ts';
import { Fake } from './fake.ts';
import { Pixels } from './interface.ts';

beforeEach(() => {
  const dark = Object.assign(new Fake(), { checkVisibility: () => true });
  vi.stubGlobal('document', { querySelector: () => dark, createElement: (tag: string) => new Fake(tag) });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '2' }));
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
