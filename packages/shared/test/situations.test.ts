import { expect, it } from 'vitest';
import { clippedNumbers } from '../src/index.ts';
import { GAMES, recordGame, type GameSetup } from './games.ts';
import { SITUATIONS, situationsOf } from './situations.ts';

/** Between them they go through everything today. If that changes, the test only takes longer. */
const FIRST = ['chaos 3 5', 'crowd 3 4', 'away 2 5', 'crowd 4 3', 'team 2 1', 'chaos 1 1', 'crowd 4 10', 'away 2 1'];

it('the games of `pnpm repetir --contra` go through every situation', { timeout: 60_000 }, () => {
  const missing = new Set(SITUATIONS);
  const clipped = clippedNumbers();
  // It stops when nothing is missing, so the order only changes how long it takes.
  const early = ({ style, players, seed }: GameSetup) => Number(FIRST.includes(`${style} ${players} ${seed}`));
  for (const setup of GAMES.toSorted((a, b) => early(b) - early(a))) {
    for (const situation of situationsOf(recordGame(setup))) missing.delete(situation);
    if (missing.size === 0) break;
  }
  // If a change of rules leaves one out, change or add games in GAMES until they reach it: without them, `IGUAL` says
  // nothing about that rule.
  expect([...missing]).toEqual([]);
  // Each of their snapshots has been written: everything fitted in its place.
  expect(clippedNumbers()).toBe(clipped);
});
