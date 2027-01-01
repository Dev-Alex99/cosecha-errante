import { expect, it } from 'vitest';
import { BEAST, GameHost, MOUTH, Stage, sec, storeOf, type PlayerInput, type World } from '../src/index.ts';
import { Beginners, botInput } from './bot.ts';

/** One player by day, with nobody to fight and nothing to do on the farm, as far from the mouth as the closest beds. */
function quiet(change: Partial<Pick<World, 'food'>> & { stock: number[] }): GameHost {
  const host = new GameHost(2, () => 3);
  host.join();
  host.world.start();
  Object.assign(host.world, change);
  Object.assign(host.world.players.get(0)!.mover, { x: MOUTH.x - 120, y: MOUTH.y });
  return host;
}
/** Nothing ripens, nobody comes, and night never falls. */
function still(w: World): void {
  w.enemies = [];
  w.clock = 0;
  for (const plot of w.plots) Object.assign(plot, { stage: Stage.Growing, t: 0 });
}

it('medio le da de comer hasta dejarla casi llena, y entonces para', () => {
  const host = quiet({ food: 60, stock: storeOf(0, 30, 0) }),
    w = host.world;
  let most = 0;
  for (let seq = 1; seq <= sec(12); seq++) {
    still(w);
    host.input(0, botInput(w, w.players.get(0)!, seq, 22));
    host.step();
    most = Math.max(most, w.food);
  }
  expect(most).toBeGreaterThanOrEqual(90);
  // What is left over when the bar is full would be lost.
  expect(most).toBeLessThan(BEAST.foodMax);
});

it('medio le da hasta la última unidad si no hay para llenarla', () => {
  const host = quiet({ food: 40, stock: storeOf(0, 3, 0) }),
    w = host.world;
  for (let seq = 1; seq <= sec(6); seq++) {
    still(w);
    host.input(0, botInput(w, w.players.get(0)!, seq, 22));
    host.step();
  }
  expect(w.stock[1]).toBe(0);
});

it('quien empieza mira la granja a su ritmo: no siempre tarda lo mismo en ver lo que ha madurado', () => {
  /** Ticks until they move, if that is what chance gives every time. */
  const notices = (chance: number): number => {
    const host = quiet({ food: 100, stock: storeOf(0, 0, 0) }),
      w = host.world,
      beginners = new Beginners(() => chance),
      p = w.players.get(0)!;
    for (let seq = 1; seq < sec(10); seq++) {
      still(w);
      // They have already looked once.
      if (seq > sec(1.5)) w.plots[0].stage = Stage.Ripe;
      const input: PlayerInput = beginners.input(w, p, seq);
      if (input.mx !== 0 || input.my !== 0) return seq;
      host.input(0, input);
      host.step();
    }
    return Infinity;
  };
  const [soon, late] = [notices(0), notices(0.99)];
  expect(soon).toBeLessThan(late);
  expect(late).toBeLessThan(sec(5));
});
