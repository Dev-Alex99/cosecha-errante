import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MAX_PLAYERS } from '@ce/shared';
import { INK } from '../src/art/palette.ts';
import { LeafBar } from '../src/growth/limbs.ts';
import { TEAM } from '../src/growth/pieces.ts';
import { Fake } from './fake.ts';

// The life of whoever plays: ten leaves on a stalk, and on it whose it is.

let painted: Uint8ClampedArray[], widths: number[];
beforeEach(() => {
  painted = [];
  widths = [];
  vi.stubGlobal('document', { createElement: (tag: string) => new Fake(tag) });
  vi.stubGlobal(
    'ImageData',
    class {
      readonly data: Uint8ClampedArray;
      constructor(width: number, height: number) {
        this.data = new Uint8ClampedArray(4 * width * height);
        painted.push(this.data);
        widths.push(width);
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
  /** Which one of all is the one under the rest. */
  const shade = (): number => box.children.findIndex((one) => one.classList.contains('shade'));
  return { life, leaves, count, tokens, shade };
}

/** The colour there, from the left and from the top of the picture painted in that place, or null. */
const pixel = (one: number, x: number, y: number): number | null => {
  const at = 4 * (y * widths[one] + x),
    [red, green, blue, alpha] = painted[one].subarray(at, at + 4);
  return x < 0 || x >= widths[one] || !alpha ? null : (red << 16) | (green << 8) | blue;
};
const pixels = (one: number): { x: number; y: number; colour: number }[] =>
  Array.from({ length: painted[one].length / 4 }, (_, i) => ({ x: i % widths[one], y: Math.floor(i / widths[one]) }))
    .map(({ x, y }) => ({ x, y, colour: pixel(one, x, y)! }))
    .filter(({ colour }) => colour !== null);

it('el tallo y cada hoja llevan tinta alrededor, para que no se confundan con lo que hay detrás', () => {
  const { leaves, shade } = bar();
  // Three of each leaf, and then the stalk in ink.
  expect(painted.length).toBeGreaterThan(3 * leaves.length + 1);
  for (let one = 0; one <= 3 * leaves.length; one++) {
    const coloured = pixels(one).filter(({ colour }) => colour !== Number(INK.replace('#', '0x')));
    expect(coloured.length).toBeGreaterThan(20);
    for (const { x, y } of coloured)
      for (const [dx, dy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ])
        expect(pixel(one, x + dx, y + dy)).not.toBe(null);
  }
  expect(shade()).toBe(0);
});

it('el tallo sale de abajo, se dobla y llega hasta la última hoja', () => {
  bar();
  // The last thing that is painted.
  const there = pixels(painted.length - 1);
  const across = (row: number): number[] => there.filter(({ y }) => y === row).map(({ x }) => x);
  expect(across(31)).toContain(3);
  // Upright until the bow, and then along the leaves.
  expect(Math.max(...across(16))).toBeLessThan(9);
  expect(Math.max(...there.map(({ x }) => x))).toBeGreaterThan(114);
});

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
  expect(looks.size).toBe(MAX_PLAYERS);
  // Who already wears it, and somebody who is not there.
  const [last] = tokens();
  life.wear(TEAM.length - 1);
  life.wear(TEAM.length);
  expect(tokens()).toEqual([last]);
});
