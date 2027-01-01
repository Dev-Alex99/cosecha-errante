import { expect, it } from 'vitest';
import { Crop, Difficulty, OFFERED, ROUTE, UPGRADES, Upgrade, type UpgradeId } from '../src/index.ts';
import { playRun } from './run.ts';
import { ASKED, STRATEGIES, type StrategyName } from './strategies.ts';

const play = (name: StrategyName) => playRun(1, 3, name, true, Difficulty.Normal, ROUTE, 0, 1, 0, 2);

it('hay un bot para cada mejora de los cultivos de siempre y otro para la vacía, y solo juegan si alguien los pide', () => {
  const firsts = ASKED.map((name) => (STRATEGIES[name as StrategyName] as { first: UpgradeId }).first);
  expect(new Set(firsts)).toEqual(
    new Set([...OFFERED.filter((id) => UPGRADES[id].crop !== Crop.Onion), Upgrade.Trial]),
  );
  expect(ASKED).not.toContain('sinTaller');
});

it('la mejora que toma de entrada cuenta, y la vacía solo le quita el sitio a otra', () => {
  const without = play('sinTaller');
  expect(play('primeroMazorca').hash).not.toBe(without.hash);
  expect(play('primeroNada').hash).not.toBe(without.hash);
});
