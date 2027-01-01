import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetSeat, keepSeat, keyTo, savedSeat } from '../src/seat.ts';
import { ofBrowser, ofTab } from '../src/storage.ts';

afterEach(() => void vi.unstubAllGlobals());

describe.each([
  ['localStorage', ofBrowser],
  ['sessionStorage', ofTab],
] as const)('what %s keeps', (name, shelf) => {
  it('is there until it is taken away', () => {
    const kept = new Map<string, string>();
    vi.stubGlobal(name, {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, text: string) => void kept.set(key, text),
      removeItem: (key: string) => void kept.delete(key),
    });
    expect(shelf.read('a')).toBeNull();
    expect(shelf.write('a', '1')).toBe(true);
    expect([shelf.read('a'), kept.get('a')]).toEqual(['1', '1']);
    shelf.erase('a');
    expect(shelf.read('a')).toBeNull();
  });

  it('is nothing if the browser does not even let it be named, and nobody stops for it', () => {
    vi.stubGlobal(name, undefined);
    Object.defineProperty(globalThis, name, {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    expect([shelf.read('a'), shelf.write('a', '1')]).toEqual([null, false]);
    expect(() => shelf.erase('a')).not.toThrow();
  });
});

it('a seat that does not fit is forgotten all the same', () => {
  const kept = new Map([['ce:seat', 'ABCD f00d']]);
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem() {
      throw new Error('QuotaExceededError');
    },
    removeItem: (key: string) => void kept.delete(key),
  });
  expect(savedSeat()).toEqual({ code: 'ABCD', token: 'f00d' });
  expect(() => keepSeat({ code: 'EFGH', token: 'beef' })).not.toThrow();
  forgetSeat();
  expect([savedSeat(), keyTo('ABCD')]).toEqual([null, undefined]);
});
