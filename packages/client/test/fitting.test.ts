import { afterEach, expect, it, vi } from 'vitest';
import { Fitting } from '../src/render/fitting.ts';

afterEach(() => void vi.unstubAllGlobals());

it('deja de valer si cambia la ventana, el zoom, la pantalla que se ve o con qué se juega', () => {
  const window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };
  const put = (change: Partial<typeof window>): void => {
    for (const [name, value] of Object.entries({ ...window, ...change })) vi.stubGlobal(name, value);
  };
  put({});
  const fitting = new Fitting();
  expect(fitting.fits(true, false)).toBe(false);
  fitting.take(true, false);
  expect(fitting.fits(true, false)).toBe(true);
  for (const change of [{ innerWidth: 1000 }, { innerHeight: 700 }, { devicePixelRatio: 1.25 }]) {
    put(change);
    expect(fitting.fits(true, false)).toBe(false);
  }
  put({});
  expect([fitting.fits(true, false), fitting.fits(false, false), fitting.fits(true, true)]).toEqual([
    true,
    false,
    false,
  ]);
  fitting.take(false, true);
  expect([fitting.inMenu, fitting.fits(false, true)]).toEqual([false, true]);
});
