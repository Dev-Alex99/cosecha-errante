import { expect, it } from 'vitest';
import { EnemyKind } from '@ce/shared';
import { Bosses, LOOKS_AT_HER } from '../src/render/boss.ts';
import type { Scene } from '../src/render/layers.ts';

it('a la que cae se la mira a ella, entera, y después al sol', () => {
  const scene = { time: 0 } as Scene;
  const bosses = new Bosses(scene);
  expect(bosses.fallen()).toBeNull();
  scene.time = 10;
  bosses.falls(EnemyKind.NestQueen, -120, 40);
  const { x, y } = bosses.fallen()!;
  expect(x).toBe(-120);
  // All of her, and not her feet, is in the middle.
  expect(40 - y).toBeGreaterThan(50);
  expect(40 - y).toBeLessThan(100);
  scene.time += LOOKS_AT_HER + 0.01;
  expect(bosses.fallen()).toBeNull();
});
