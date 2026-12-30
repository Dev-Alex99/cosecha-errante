import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { clippedNumbers } from '../src/index.ts';
import { GAMES, recordGame, type GameSetup } from './games.ts';
import { reachAll, type Notes } from './quickest.ts';
import { SITUATIONS, situationsOf } from './situations.ts';

/**
 * What each game went through here the last time: with it, a few reach everything. Whoever does not have it, or changes the
 * rules, plays more of them once.
 */
const FOLDER = resolve(import.meta.dirname, '../../../.verify');
const NOTES = join(FOLDER, 'situations.json');

const readNotes = (): Notes => {
  try {
    return JSON.parse(readFileSync(NOTES, 'utf8')) as Notes;
  } catch {
    return {};
  }
};

const nameOf = ({ style, players, seed, restarted, route }: GameSetup): string =>
  `${style} ${players} ${seed}${restarted ? ' again' : ''}${route === undefined ? '' : ` by ${route}`}`;

/** One of each style by turns, from the end: those chosen for something that hardly ever happens go last in their list. */
function byTurns(setups: readonly GameSetup[]): GameSetup[] {
  const turn = new Map<string, number>();
  return setups
    .toReversed()
    .map((setup) => {
      const list = `${setup.style} ${setup.restarted} ${setup.route}`;
      const at = turn.get(list) ?? 0;
      turn.set(list, at + 1);
      return { setup, at };
    })
    .toSorted((a, b) => a.at - b.at)
    .map(({ setup }) => setup);
}

it('the games of `pnpm repetir --contra` go through every situation', { timeout: 60_000 }, () => {
  const games = new Map(byTurns(GAMES).map((setup) => [nameOf(setup), setup]));
  expect(games.size).toBe(GAMES.length);
  const clipped = clippedNumbers();
  const { missing, notes } = reachAll([...games.keys()], SITUATIONS, readNotes(), (name) =>
    situationsOf(recordGame(games.get(name)!)),
  );
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(NOTES, JSON.stringify(notes));
  // If a change of rules leaves one out, change or add games in GAMES until they reach it: without them, `IGUAL` says
  // nothing about that rule.
  expect(missing).toEqual([]);
  // Each of their snapshots has been written: everything fitted in its place.
  expect(clippedNumbers()).toBe(clipped);
});
