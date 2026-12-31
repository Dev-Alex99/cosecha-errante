import { expect } from 'vitest';
import { BOON, GameHost, NIGHT_TICKS, runState, type BoonId, type RunState } from '../src/index.ts';

// A game to choose things for the shell in.

/** A game that has started, with that many players and nobody to fight. */
export function playing(players: number, seed = 3): GameHost {
  const host = new GameHost(1, () => seed);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'start' });
  host.step();
  host.world.enemies = [];
  return host;
}
/** The night ends in the next tick. */
export function outlive(host: GameHost): void {
  Object.assign(host.world, { night: true, clock: NIGHT_TICKS - 1, food: 60, enemies: [] });
  host.step();
  host.world.enemies = [];
}
export const vote = (host: GameHost, id: number, boon: BoonId): void => host.command(id, { t: 'boon', boon });
/** What everybody is told: only that reaches a client. */
export const told = (host: GameHost): RunState => runState(host.world, 0);
/** Until the time to choose is over. */
export function wait(host: GameHost): void {
  while (host.world.clock < BOON.open) host.step();
}
/** The game with those already chosen, whatever was on offer. */
export function having(players: number, ...boons: BoonId[]): GameHost {
  const host = playing(players);
  for (const boon of boons) {
    host.world.choice = [boon];
    host.step();
    for (let id = 0; id < players; id++) vote(host, id, boon);
    host.step();
  }
  expect(told(host).boons).toEqual(boons);
  return host;
}
