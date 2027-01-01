import { expect, it } from 'vitest';
import {
  CROPS,
  Crop,
  Difficulty,
  OFFERED,
  ROUTE,
  Stage,
  UPGRADES,
  Upgrade,
  World,
  type UpgradeId,
} from '../src/index.ts';
import { takes } from './harvest.ts';
import { playRun } from './run.ts';
import { ADAPTIVE, ASKED, STRATEGIES, type StrategyName } from './strategies.ts';

const play = (name: StrategyName) => playRun(1, 3, name, true, Difficulty.Normal, ROUTE, 0, 1, 0, 2);

it('hay un bot para cada mejora del taller y otro para la vacía, y solo juegan si alguien los pide', () => {
  const firsts = ASKED.map((name) => (STRATEGIES[name as StrategyName] as { first: UpgradeId }).first);
  expect(new Set(firsts)).toEqual(
    new Set([...OFFERED.filter((id) => UPGRADES[id].crafted !== undefined), Upgrade.Trial]),
  );
  expect(ASKED).not.toContain('sinTaller');
});

it('la mejora que toma de entrada cuenta, y la vacía solo le quita el sitio a otra', () => {
  const without = play('sinTaller');
  expect(play('primeroMazorca').hash).not.toBe(without.hash);
  expect(play('primeroNada').hash).not.toBe(without.hash);
});

it('quien lleva la carretilla espera a que lo maduro del bancal dé el doble, si lo inquieto le da tiempo', () => {
  const { ripe, restless } = CROPS[Crop.Corn];
  const waits = (upgrades: UpgradeId[], left: number, near: object): boolean => {
    const w = new World(1),
      p = w.addPlayer(0)!;
    w.start();
    w.stock.fill(0);
    p.upgrades = upgrades;
    Object.assign(w.plots[0], { stage: Stage.Restless, crop: Crop.Corn, t: restless - left });
    Object.assign(w.plots[1], { stage: Stage.Ripe, crop: Crop.Corn, t: ripe - 30, ...near });
    return !takes(w, p, 0, ADAPTIVE, { foes: 0, piling: false, lost: false });
  };
  const { Barrow } = Upgrade;
  expect(waits([Barrow], restless, {})).toBe(true);
  expect(waits([], restless, {})).toBe(false);
  expect(waits([Barrow], 30, {})).toBe(false);
  expect(waits([Barrow], restless, { frozen: true })).toBe(false);
  expect(waits([Barrow], restless, { stage: Stage.Growing })).toBe(false);
});
