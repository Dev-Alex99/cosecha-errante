import { expect } from 'vitest';
import { openPlots } from '../src/systems/plots.ts';
import {
  Awakened,
  BEAST,
  Crop,
  DAY_TICKS,
  Difficulty,
  ENEMIES,
  EnemyKind,
  FIRST_REIGN,
  Leg,
  Nest,
  PLAYER,
  PLOTS,
  QUEEN,
  Stage,
  World,
  sec,
  type Enemy,
} from '../src/index.ts';

/** At the pass, a step before the last night falls. */
export function waiting(players = 1, difficulty: Difficulty = Difficulty.Normal): World {
  const w = new World(7);
  w.difficulty = difficulty;
  for (let id = 0; id < players; id++) w.addPlayer(id);
  w.start();
  // As the first tick of any game does.
  openPlots(w);
  for (const { mover } of w.players.values()) Object.assign(mover, { x: 260, y: 0 });
  Object.assign(w, { leg: Leg.Pass, distance: BEAST.journey, clock: DAY_TICKS - 1, enemies: [], day: 3 });
  return w;
}
export const queenOf = (w: World): Enemy => w.enemies.find(({ kind }) => kind === EnemyKind.NestQueen)!;

/** A tick in which neither the beast nor anybody else dies. */
export function live(w: World): void {
  Object.assign(w, { beastHp: BEAST.hp, food: 50 });
  for (const p of w.players.values()) Object.assign(p, { hp: PLAYER.hp, downed: false });
  w.events.length = 0;
  w.step();
}
/** Alone with her, already up there and with nothing else on its way. */
export function facing(x = 0, y = -60, players = 1): { w: World; queen: Enemy } {
  const w = waiting(players);
  live(w);
  const queen = queenOf(w);
  w.enemies = [queen];
  w['wave'].budget = 0;
  Object.assign(queen, { x, y, state: 'walk', age: 0 });
  return { w, queen };
}
export const ripe = (w: World, ...plots: number[]): void => {
  for (const i of plots)
    w.plots[i] = { stage: Stage.Ripe, crop: Crop.Corn, t: 0, patience: 1, compost: false, wild: false, frozen: false };
};
export function until(w: World, done: () => boolean, seconds = 30): void {
  for (let i = 0; i < sec(seconds) && !done(); i++) {
    live(w);
    w.enemies = w.enemies.filter(
      ({ kind }) => kind === EnemyKind.NestQueen || kind === Nest.Brood || ENEMIES[kind].family === 'awakened',
    );
  }
  expect(done()).toBe(true);
}
/** Right behind the first plant of a bed, with her jaws on it. */
export function eating(): { w: World; queen: Enemy } {
  const { w, queen } = facing(PLOTS[0].x, PLOTS[0].y - QUEEN.behind);
  ripe(w, 0);
  until(w, () => queen.state === 'eat', 1);
  return { w, queen };
}

/** An awakened plant that nothing kills. */
export function awakened(w: World, x: number, y: number): Enemy {
  const plant = w.spawnEnemy(Awakened.Corn, x, y)!;
  return Object.assign(plant, { hp: 500, maxHp: 500 });
}

/** In the third phase, as soon as her gown is gone. */
export function bare(x = -100, y = 0, players = 1): { w: World; queen: Enemy } {
  const { w, queen } = facing(x, y, players);
  Object.assign(queen, { state: 'run', brood: FIRST_REIGN.steps.length, hp: queen.maxHp * 0.4, cooldown: 0 });
  return { w, queen };
}
