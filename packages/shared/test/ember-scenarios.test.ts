import { describe, expect, it } from 'vitest';
import { Btn, Crop, ENEMIES, EnemyKind, Leg, Shot, Stage, sec, type Enemy, type World } from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

// What each scene of the Rescoldo is for: if a change of numbers empties one, `pnpm ver` would go on saying `ok`.

type Name = Extract<keyof typeof SCENARIOS, `rescoldo${string}`>;
const emberOf = (w: World): Enemy | undefined => w.enemies.find(({ kind }) => kind === EnemyKind.EmberColossus);

/** With its hands still. The wait between two crops only goes on while the player says something. */
const still = (w: World, tick: number): void =>
  w.applyInput(0, { seq: tick + 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });

/** What it does in that time, and the world after it. */
function play(name: Name, seconds: number, meanwhile: (w: World, tick: number) => void = still) {
  const w = buildWorld(SCENARIOS[name]);
  const done = [emberOf(w)!.state];
  for (let i = 0; i < sec(seconds); i++) {
    meanwhile(w, i);
    w.step();
    const now = emberOf(w)?.state;
    if (now && now !== done.at(-1)) done.push(now);
  }
  return { w, done };
}
const use = (w: World, tick: number, crop: number): void => {
  const { x, y } = emberOf(w)!;
  w.applyInput(0, { seq: tick + 1, mx: 0, my: 0, ax: Math.round(x), ay: Math.round(y), buttons: Btn.Use, crop });
};

describe('las escenas del Rescoldo', () => {
  it('en rescoldo llega al corazón y lo muerde', () => {
    expect(play('rescoldo', 14).done).toEqual(expect.arrayContaining(['walk', 'gape', 'bite']));
  });

  it('en rescoldo-placa, chile y calabaza le arrancan una', () => {
    const { done } = play('rescoldo-placa', 5, (w, tick) => {
      if (tick === 3) use(w, tick, Crop.Chili);
      else if (tick === 40) use(w, tick, Crop.Pumpkin);
      else still(w, tick);
    });
    expect(done).toEqual(expect.arrayContaining(['glow', 'crack']));
  });

  it('en rescoldo-lava sale bajo el bancal, y dos plantas despiertan', () => {
    let pools = 0;
    const { w, done } = play('rescoldo-lava', 6, ({ projectiles }) => {
      pools = Math.max(pools, projectiles.filter(({ kind }) => kind === Shot.Lava).length);
    });
    expect(done).toEqual(expect.arrayContaining(['stoke', 'pour']));
    expect(pools).toBe(1);
    expect(w.plots.slice(0, 3).map(({ stage }) => stage)).toEqual([Stage.Empty, Stage.Empty, Stage.Empty]);
    expect(w.plots[6].stage).not.toBe(Stage.Empty);
  });

  it('en rescoldo-corazon encadena los tres golpes', () => {
    expect(play('rescoldo-corazon', 6).done.join(' ')).toContain('first second third spent');
  });

  it('en rescoldo-4 la lava sale en dos bancales a la vez', () => {
    let swells = 0;
    play('rescoldo-4', 5, ({ projectiles }) => {
      swells = Math.max(swells, projectiles.filter(({ kind }) => kind === Shot.Swell).length);
    });
    expect(swells).toBe(2);
  });

  const shoot = (w: World, tick: number): void => {
    const ember = emberOf(w);
    if (ember) w.applyInput(0, { seq: tick + 1, mx: 0, my: 0, ax: ember.x, ay: ember.y, buttons: Btn.Fire, crop: 0 });
  };

  it('en rescoldo-cae, una piedra acaba con él', () => {
    expect(emberOf(play('rescoldo-cae', 1.5, shoot).w)).toBeUndefined();
  });

  it('en rescoldo-ultimo, además parece que amanece, y la lava que venía no llega a salir', () => {
    const before: number[] = [];
    const { w } = play('rescoldo-ultimo', 1.5, (w, tick) => {
      if (tick === 0) before.push(...w.projectiles.map(({ kind }) => kind));
      shoot(w, tick);
    });
    expect(before).toContain(Shot.Swell);
    expect([w.leg, w.projectiles.length, w.plots[0].stage]).toEqual([Leg.Return, 0, Stage.Ripe]);
  });

  it('entre todas se ve todo lo que hace, menos trepar y perder la costra', () => {
    const hurt = (every: number) => (w: World, tick: number) => {
      const ember = emberOf(w);
      if (!ember || tick % every !== every - 1) return;
      w.hurtEnemy(ember, 1e4, 1, 0, 0, 0);
    };
    const seen = new Set([
      ...play('rescoldo', 16).done,
      ...play('rescoldo-placa', 12, (w, tick) => {
        if (tick === 3) use(w, tick, Crop.Chili);
        hurt(60)(w, tick);
      }).done,
      ...play('rescoldo-lava', 40, (w) => {
        // With nothing planted it only has the heart to go for.
        for (const plot of w.plots) plot.stage = Stage.Empty;
      }).done,
      ...play('rescoldo-lava', 30, hurt(sec(9))).done,
      ...play('rescoldo-corazon', 40).done,
    ]);
    const all = Object.keys(ENEMIES[EnemyKind.EmberColossus].states);
    expect(all.filter((state) => !seen.has(state) && state !== 'climb' && state !== 'shed')).toEqual([]);
  });
});
