import { describe, expect, it } from 'vitest';
import {
  Btn,
  CROPS,
  Crop,
  EnemyKind,
  MOUTH,
  Shot,
  Stage,
  TEARS,
  Weeps,
  sec,
  weepsOf,
  type World,
} from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

const press = (w: World, buttons: number, ax = 0, ay = 0): void =>
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax, ay, buttons, crop: Crop.Onion });
const run = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) w.step();
};

describe('las escenas de la cebolla', () => {
  it('en cebollas hay una de cada edad, y ninguna despierta en los primeros segundos', () => {
    const w = buildWorld(SCENARIOS.cebollas);
    expect(w.plots.map(({ stage }) => stage)).toEqual(expect.arrayContaining(Object.values(Stage).filter(Boolean)));
    expect(w.plots.every(({ stage, crop }) => stage === Stage.Empty || crop === Crop.Onion)).toBe(true);
    run(w, sec(4));
    expect(w.enemies).toEqual([]);
  });

  it('en llanto, una cebolla tirada al grupo alcanza a casi todos', () => {
    const w = buildWorld(SCENARIOS.llanto);
    expect(w.night).toBe(true);
    press(w, Btn.Use, 118, 0);
    const [thrown] = w.projectiles;
    expect(thrown.kind).toBe(Shot.Onion);
    const there = w.enemies.length;
    run(w, TEARS.flight + 1);
    // Some of them do not live to cry.
    const missed = w.enemies.filter(({ crying }) => crying === 0).length;
    expect(there - missed).toBeGreaterThanOrEqual(6);
  });

  it('en cebolla-despierta, va a por quien juega y llora en un par de segundos', () => {
    const w = buildWorld(SCENARIOS['cebolla-despierta']);
    expect(w.enemies.map(({ kind }) => kind)).toEqual([EnemyKind.Onion]);
    let seen = false;
    for (let i = 0; i < sec(3); i++) {
      w.step();
      seen ||= w.projectiles.some(({ kind }) => kind === Shot.Sob);
    }
    expect(seen).toBe(true);
  });

  it('en llanto-jefe basta una para que el jefe, que ya llora menos, acabe por no notarla', () => {
    const w = buildWorld(SCENARIOS['llanto-jefe']);
    const [boss] = w.enemies;
    const seen = new Set<number>();
    press(w, Btn.Use, boss.x, boss.y);
    for (let i = 0; i < sec(4); i++) {
      w.step();
      seen.add(weepsOf(boss));
    }
    expect([...seen]).toEqual([Weeps.No, Weeps.Less, Weeps.Dry]);
  });

  it('en cebolla-boca, quien juega puede dársela ya, y hay que regar y hay que crecer', () => {
    const w = buildWorld(SCENARIOS['cebolla-boca']);
    const { x, y } = w.players.get(0)!.mover;
    expect(Math.hypot(x - MOUTH.x, y - MOUTH.y)).toBeLessThan(MOUTH.r);
    const count = (stage: number): number => w.plots.filter((plot) => plot.stage === stage).length;
    const dry = count(Stage.Dry);
    expect(dry).toBeGreaterThan(CROPS[Crop.Onion].effect!.weeps!.waters);
    expect(count(Stage.Growing)).toBeGreaterThan(0);
    press(w, Btn.Interact);
    expect(dry - count(Stage.Dry)).toBe(CROPS[Crop.Onion].effect!.weeps!.waters);
  });
});
