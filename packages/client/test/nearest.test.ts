import { expect, it } from 'vitest';
import { Crop, EnemyKind, type EnemyView } from '@ce/shared';
import { nearest } from '../src/touch/nearest.ts';

const of = (...all: [EnemyKind, number, string?][]) => ({
  enemies: new Map(
    all.map(([kind, x, state = 'walk'], id) => [id, { id, kind, x, y: 0, hp: 1, state } as unknown as EnemyView]),
  ),
});
const HERE = { x: 0, y: 0 };
const at = (...all: Parameters<typeof of>) => nearest(of(...all), 'fire', Crop.Corn, HERE)?.x ?? null;

it('a touch goes for the nearest one that the weapon reaches', () => {
  expect(at([EnemyKind.Tick, 90], [EnemyKind.Tick, -60], [EnemyKind.Tick, 200])).toBe(-60);
  // A stone stops after 213 units, and it is enough to touch the edge of whoever is there.
  expect(at([EnemyKind.Tick, 220])).toBe(220);
  expect(at([EnemyKind.Tick, 260])).toBeNull();
  expect(at()).toBeNull();
});

it('nobody goes for what nothing can hit', () => {
  expect(at([EnemyKind.EmberColossus, 60, 'climb'], [EnemyKind.Tick, 150])).toBe(150);
  expect(at([EnemyKind.EmberColossus, 60, 'climb'])).toBeNull();
});

it('each crop has its own reach', () => {
  const with_ = (crop: (typeof Crop)[keyof typeof Crop]) => nearest(of([EnemyKind.Tick, 120]), 'use', crop, HERE)?.x;
  expect(with_(Crop.Chili)).toBeUndefined();
  expect([Crop.Corn, Crop.Pumpkin, Crop.Onion].map(with_)).toEqual([120, 120, 120]);
});

it('a nest only counts when there is nobody else', () => {
  expect(at([EnemyKind.Nest, 40, 'shut'], [EnemyKind.Tick, 150])).toBe(150);
  expect(at([EnemyKind.Nest, 40, 'shut'])).toBe(40);
});
