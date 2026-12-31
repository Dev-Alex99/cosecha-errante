import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isGone, leaveWish, takeWish, type Wish } from '../src/renewal.ts';

describe('what was asked for in a page of an older version', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each<Wish>(['solo', 'create', { room: 'ABCD' }, { room: 'ABCDEFGH' }])(
    'is given to the next one, and only to it: %o',
    (wish) => {
      leaveWish(wish);
      expect(takeWish()).toEqual(wish);
      expect(takeWish()).toBe(null);
    },
  );
});

describe('a version is gone', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answers = (answer: () => Promise<{ status: number }>) => {
    const ask = vi.fn<(file: string, how: RequestInit) => Promise<{ status: number }>>(answer);
    vi.stubGlobal('fetch', ask);
    return ask;
  };

  it('only when the server says that it does not have its file, and what the browser keeps does not count', async () => {
    const ask = answers(() => Promise.resolve({ status: 404 }));
    expect(await isGone('/assets/index-a.js')).toBe(true);
    expect(ask).toHaveBeenCalledWith(
      '/assets/index-a.js',
      expect.objectContaining({ method: 'HEAD', cache: 'no-store' }),
    );
    answers(() => Promise.resolve({ status: 200 }));
    expect(await isGone('/assets/index-a.js')).toBe(false);
    answers(() => Promise.resolve({ status: 503 }));
    expect(await isGone('/assets/index-a.js')).toBe(false);
  });

  it('not without a network', async () => {
    answers(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await isGone('/assets/index-a.js')).toBe(false);
  });
});
