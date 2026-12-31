import { expect } from 'vitest';

import { Biome, Crop, ENEMIES, EnemyKind, HUNGER, sec, type Enemy, type World } from '../src/index.ts';
import { live, waiting } from './queen-scene.ts';

export const KIND = EnemyKind.WhiteHunger;
export const { states } = ENEMIES[KIND];
export const hungerOf = (w: World): Enemy => w.enemies.find(({ kind }) => kind === KIND)!;

/** Alone with it, already up there, after it has lost some parts of its life. */
export function facing(state: string, lost = 0, players = 1): { w: World; hunger: Enemy } {
  const w = waiting(players);
  w.biome = Biome.Ice;
  live(w);
  const hunger = hungerOf(w);
  w.enemies = [hunger];
  w['wave'].budget = 0;
  const hp = hunger.maxHp * (lost > 0 ? HUNGER.steps[lost - 1] : 1);
  Object.assign(hunger, { x: 0, y: -60, state, age: 0, brood: lost, hp, cooldown: sec(30), dx: sec(30), dy: 0 });
  return { w, hunger };
}
export const stand = (w: World, x: number, y: number, id = 0): void =>
  void Object.assign(w.players.get(id)!.mover, { x, y });
/** Until it does that, with nobody else around. */
export function until(w: World, hunger: Enemy, state: string, seconds = 20): void {
  for (let i = 0; i < sec(seconds) && hunger.state !== state; i++) live(w);
  expect(hunger.state).toBe(state);
}
export const wait = (w: World, ticks: number): void => {
  for (let i = 0; i < ticks; i++) live(w);
};
export const plant = (w: World, plot: number, stage: number, t = 0): void =>
  void Object.assign(w.plots[plot], { stage, crop: Crop.Corn, t, patience: 1, compost: false, wild: false });
/** One key, from where that player stands. */
export function press(w: World, buttons: number, crop: number = Crop.Corn, at = { x: 0, y: 0 }): void {
  const p = w.players.get(0)!;
  Object.assign(p, { interactCd: 0 });
  p.mover.useCd = 0;
  w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: at.x, ay: at.y, buttons, crop });
}
export const total = (units: readonly number[]): number => units.reduce((a, b) => a + b);
