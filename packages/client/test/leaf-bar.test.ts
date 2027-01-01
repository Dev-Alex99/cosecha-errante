import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LeafBar } from '../src/growth/limbs.ts';
import { TEAM } from '../src/growth/pieces.ts';
import { Fake } from './fake.ts';

// The life of whoever plays: ten leaves on a stalk, and on it whose it is.

let painted: Uint8ClampedArray[];
beforeEach(() => {
  painted = [];
  vi.stubGlobal('document', { createElement: (tag: string) => new Fake(tag) });
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data: Uint8ClampedArray;
      constructor(width: number, height: number) {
        this.data = new Uint8ClampedArray(4 * width * height);
        painted.push(this.data);
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

function bar() {
  const box = new Fake(),
    life = new LeafBar(box as unknown as HTMLElement),
    leaves = box.children.filter((one) => one.tag === 'b'),
    count = (name: string): number => leaves.filter((one) => one.classList.contains(name)).length;
  const tokens = (): Fake[] => box.children.filter((one) => one.classList.contains('token'));
  return { life, leaves, count, tokens };
}

it.each([
  [1, 0, 0],
  [0.95, 0, 1],
  [0.5, 5, 0],
  [0.14, 8, 1],
  [0, 10, 0],
])('con %f de vida faltan %i hojas y %i se seca', (life, off, dry) => {
  const { life: mine, count } = bar();
  mine.set(life);
  expect([count('off'), count('dry')]).toEqual([off, dry]);
});

it('al perder vida dice qué hoja lo nota, y al recuperarla, ninguna', () => {
  const { life, leaves } = bar();
  expect(life.set(1)).toBe(null);
  expect(life.set(0.72)).toBe(leaves[7]);
  expect(life.set(0.9)).toBe(null);
  expect(life.set(0)).toBe(leaves[0]);
});

it('lleva el lazo y el sombrero de quien juega, y solo los suyos', () => {
  const { life, tokens } = bar();
  const looks = new Set([String(painted.at(-1))]);
  expect(tokens()).toHaveLength(1);
  for (let player = 1; player < TEAM.length; player++) {
    const [before] = tokens();
    life.wear(player);
    expect(tokens()).toHaveLength(1);
    expect(tokens()[0]).not.toBe(before);
    looks.add(String(painted.at(-1)));
  }
  expect(looks.size).toBe(TEAM.length);
  // Who already wears it, and somebody who is not there.
  const [last] = tokens();
  life.wear(TEAM.length - 1);
  life.wear(TEAM.length);
  expect(tokens()).toEqual([last]);
});
