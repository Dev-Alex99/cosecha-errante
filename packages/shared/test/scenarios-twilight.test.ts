import { expect, it } from 'vitest';
import { EnemyKind, sec } from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

it('en atardecer y en noche-superada la luz cambia enseguida, y quien quedaba sigue ahí', () => {
  const w = buildWorld(SCENARIOS.atardecer);
  expect([w.night, w.enemies.length, Object.values(w.stock)]).toEqual([false, 1, w.stock]);
  for (let i = 0; i < sec(6); i++) w.step();
  expect(w.night).toBe(true);
  const over = buildWorld(SCENARIOS['noche-superada']);
  expect([over.night, over.enemies.length]).toEqual([true, 3]);
  for (let i = 0; i < sec(1.5); i++) over.step();
  expect([over.night, over.enemies.filter(({ kind }) => kind === EnemyKind.Tick)]).toMatchObject([false, [{}, {}, {}]]);
});
