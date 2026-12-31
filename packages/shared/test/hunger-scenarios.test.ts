import { describe, expect, it } from 'vitest';
import { Btn, Crop, ENEMIES, EnemyKind, PLAYER, Shot, sec, type Enemy, type World } from '../src/index.ts';
import { SCENARIOS, buildWorld } from '../src/scenarios.ts';

// What each scene of the White Hunger is for: if a change of numbers empties one, `pnpm ver` would go on saying `ok`.

type Name = Extract<keyof typeof SCENARIOS, `hambre${string}`>;
const hungerOf = (w: World): Enemy | undefined => w.enemies.find(({ kind }) => kind === EnemyKind.WhiteHunger);

/** With its hands still. The wait between two crops only goes on while the player says something. */
const still = (w: World, tick: number): void => press(w, tick, 0);
const press = (w: World, tick: number, buttons: number, crop: number = Crop.Corn): void => {
  const { x, y } = hungerOf(w) ?? { x: 0, y: 0 };
  w.applyInput(0, { seq: tick + 1, mx: 0, my: 0, ax: Math.round(x), ay: Math.round(y), buttons, crop });
};

/** What it does in that time, and the world after it. */
function play(name: Name, seconds: number, meanwhile: (w: World, tick: number) => void = still) {
  const w = buildWorld(SCENARIOS[name]);
  const done = [hungerOf(w)!.state];
  for (let i = 0; i < sec(seconds); i++) {
    meanwhile(w, i);
    w.step();
    const now = hungerOf(w)?.state;
    if (now && now !== done.at(-1)) done.push(now);
  }
  return { w, done };
}
const frozen = (w: World): number => w.plots.filter((plot) => plot.frozen).length;
const units = (of: readonly number[]): number => of.reduce((a, b) => a + b);

describe('las escenas del Hambre Blanca', () => {
  it('en hambre, el suelo de un bancal avisa y se hiela entero', () => {
    let marks = 0;
    const { w, done } = play('hambre', 5, (world, tick) => {
      still(world, tick);
      marks = Math.max(marks, world.projectiles.filter(({ kind }) => kind === Shot.Frost).length);
    });
    expect(done).toEqual(expect.arrayContaining(['inhale', 'exhale']));
    expect([marks, frozen(w)]).toEqual([1, 3]);
  });

  it('en hambre-golpe se yergue y deja caer su peso sobre quien está cerca', () => {
    const { w, done } = play('hambre-golpe', 3);
    expect(done.join(' ')).toContain('rear stomp');
    expect(w.players.get(0)!.hp).toBeLessThan(PLAYER.hp);
  });

  it('en hambre-hielo, el agua suelta la parcela de al lado', () => {
    const { w } = play('hambre-hielo', 0.5, (world, tick) => press(world, tick, tick === 3 ? Btn.Interact : 0));
    expect(frozen(w)).toBe(5);
  });

  it('en hambre-ventisca golpea desde la nieve', () => {
    expect(play('hambre-ventisca', 6).done.join(' ')).toContain('stalk loom rake');
  });

  it('en hambre-farol, la luz la descubre y se apaga', () => {
    const { w, done } = play('hambre-farol', 5);
    expect(done).toContain('bared');
    expect(w.dimmed).toEqual([6, 4]);
  });

  it('en hambre-almacen se come lo que hay en el hielo y hiela más', () => {
    const w = buildWorld(SCENARIOS['hambre-almacen']);
    const before = units(w.stock) + units(w.iced);
    const after = play('hambre-almacen', 4);
    expect(after.done).toEqual(expect.arrayContaining(['crave', 'gorge']));
    expect(units(after.w.stock) + units(after.w.iced)).toBeLessThan(before);
    expect(units(after.w.iced)).toBeGreaterThan(0);
  });

  it('en hambre-4 aspira el almacén de todo el equipo', () => {
    const { w, done } = play('hambre-4', 5);
    expect(done).toContain('gorge');
    expect(w.players.size).toBe(4);
  });

  it('en hambre-cae, una piedra acaba con ella y todo se deshiela', () => {
    const { w } = play('hambre-cae', 1.5, (world, tick) => press(world, tick, Btn.Fire));
    expect(hungerOf(w)).toBeUndefined();
    expect([frozen(w), units(w.iced), w.dimmed.length]).toEqual([0, 0, 0]);
  });

  it('entre todas se ve todo lo que hace, menos trepar', () => {
    const hurt = (every: number, damage: number) => (w: World, tick: number) => {
      const hunger = hungerOf(w);
      if (hunger && tick % every === every - 1) w.hurtEnemy(hunger, damage, 1, 0, 0, 0);
      still(w, tick);
    };
    /** Whoever plays walks up to it. */
    const near = (w: World, tick: number): void => {
      const { x, y } = hungerOf(w)!,
        { mover } = w.players.get(0)!;
      const [mx, my] = [x - mover.x, y - mover.y].map((far) => 127 * Math.sign(far));
      w.applyInput(0, { seq: tick + 1, mx, my, ax: Math.round(x), ay: Math.round(y), buttons: 0, crop: Crop.Corn });
    };
    const seen = new Set([
      ...play('hambre', 25).done,
      ...play('hambre', 60, hurt(sec(5), 1e4)).done,
      ...play('hambre', 6, hurt(sec(1.5), 20)).done,
      ...play('hambre-golpe', 3).done,
      ...play('hambre-almacen', 8, near).done,
      ...play('hambre-ventisca', 30).done,
      ...play('hambre-farol', 8).done,
      ...play('hambre-almacen', 30).done,
      ...play('hambre-almacen', 6, hurt(sec(1.5), 20)).done,
    ]);
    const all = Object.keys(ENEMIES[EnemyKind.WhiteHunger].states);
    expect(all.filter((state) => !seen.has(state) && state !== 'climb')).toEqual([]);
  });
});
