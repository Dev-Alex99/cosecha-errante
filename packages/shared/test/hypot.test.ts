import { describe, expect, it } from 'vitest';
import { hypot, isWithin } from '../src/hypot.ts';
import { seeded } from './random.ts';

// The recorded games and the hashes of the balance depend on the last bit.
describe('the distance', () => {
  it('is that of Math.hypot, bit by bit', () => {
    const random = seeded(151);
    const different: number[][] = [];
    for (let i = 0; i < 20_000; i++) {
      const size = 10 ** (random() * 12 - 6);
      const dx = (random() * 2 - 1) * size,
        dy = (random() * 2 - 1) * (i % 2 ? size : 400);
      if (!Object.is(hypot(dx, dy), Math.hypot(dx, dy))) different.push([dx, dy]);
    }
    expect(different).toEqual([]);
  });
  it('is also right along an axis and at no distance', () => {
    expect([hypot(0, 0), hypot(-0, 0), hypot(-5, 0), hypot(0, -7), hypot(3, -4)]).toEqual([0, 0, 5, 7, 5]);
  });
  it('is within a reach only when it is less, on any side', () => {
    for (const [dx, dy] of [
      [3, 4],
      [-3, 4],
      [4, -3],
      [5, 0],
      [0, -5],
    ] as const) {
      expect(isWithin(dx, dy, 5)).toBe(false);
      expect(isWithin(dx, dy, 5.01)).toBe(true);
    }
  });
});
