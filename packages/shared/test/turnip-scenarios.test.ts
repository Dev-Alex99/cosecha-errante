import { describe, expect, it } from 'vitest';
import { BEAST, BRISTLES, Btn, Crop, DECOY, EnemyKind, MOUTH, Shot, Stage, sec, type World } from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

const press = (w: World, buttons: number, ax = 0, ay = 0): void =>
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax, ay, buttons, crop: Crop.Turnip });
const run = (w: World, ticks: number, each: () => void = () => {}): void => {
  for (let i = 0; i < ticks; i++) {
    w.step();
    each();
  }
};

describe('las escenas del nabo', () => {
  it('en nabos hay uno de cada edad, y ninguno despierta en los primeros segundos', () => {
    const w = buildWorld(SCENARIOS.nabos);
    expect(w.plots.map(({ stage }) => stage)).toEqual(expect.arrayContaining(Object.values(Stage).filter(Boolean)));
    run(w, sec(4));
    expect(w.enemies).toEqual([]);
  });

  it('en senuelo, uno tirado detrás del grupo se los lleva a todos y se lo comen antes de que se apague', () => {
    const w = buildWorld(SCENARIOS.senuelo);
    press(w, Btn.Use, 150, 0);
    let stood = 0;
    run(w, DECOY.flight + sec(3), () => {
      if (w.projectiles.some(({ kind }) => kind === Shot.Decoy)) stood++;
      expect(w.beastHp).toBe(BEAST.hp);
    });
    expect(stood).toBeGreaterThan(sec(1));
    expect(stood).toBeLessThan(DECOY.lasts);
  });

  it('en senuelo-reina, la Reina va a por él y se atraganta', () => {
    const w = buildWorld(SCENARIOS['senuelo-reina']);
    press(w, Btn.Use, -100, 20);
    const seen = new Set<string>();
    run(w, sec(6), () => void seen.add(w.enemies.find(({ kind }) => kind === EnemyKind.NestQueen)!.state));
    expect([...seen]).toEqual(expect.arrayContaining(['eat', 'reel']));
  });

  it('en nabo-despierto, se entierra, nada por debajo y muerde en unos segundos', () => {
    const w = buildWorld(SCENARIOS['nabo-despierto']);
    const seen = new Set<string>();
    run(w, sec(6), () => void seen.add(w.enemies[0].state));
    expect([...seen]).toEqual(['walk', 'dig', 'under', 'rise', 'snap', 'dizzy']);
  });

  it('en nabo-boca, quien juega puede darlo ya, y quien muerde el corazón se pincha', () => {
    const w = buildWorld(SCENARIOS['nabo-boca']);
    const { x, y } = w.players.get(0)!.mover;
    expect(Math.hypot(x - MOUTH.x, y - MOUTH.y)).toBeLessThan(MOUTH.r);
    press(w, Btn.Interact);
    const all = [...w.enemies],
      { hp } = all[0];
    run(w, sec(2));
    expect(all.map((e) => e.hp)).toEqual(all.map(() => hp - BRISTLES.damage));
    expect(w.beastHp).toBeLessThan(BEAST.hp);
    run(w, sec(3));
    expect(w.enemies).toEqual([]);
  });
});
