import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { clippedNumbers } from '../src/index.ts';
import { GAMES, recordGame, type GameSetup } from './games.ts';
import { reachAll, type Notes } from './quickest.ts';
import { SITUATIONS, watch } from './situations.ts';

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

const nameOf = ({ style, players, seed, restarted, seeds = [] }: GameSetup): string =>
  `${style} ${players} ${seed}${restarted ? ' again' : ''}${seeds.map((crop) => ` ${crop}`).join('')}`;

/** Those of each style, from the end: the ones chosen for something that hardly ever happens go last in their list. */
function byStyle(setups: readonly GameSetup[]): string[][] {
  const lists = new Map<string, string[]>();
  for (const setup of setups.toReversed()) {
    const style = `${setup.style} ${setup.restarted}`;
    lists.set(style, [...(lists.get(style) ?? []), nameOf(setup)]);
  }
  return [...lists.values()];
}

/** What a game goes through while it is recorded: `recording.test.ts` says that it is the same when it is played again. */
function play(setup: GameSetup): { seen: Iterable<string>; cost: number } {
  let eye!: ReturnType<typeof watch>;
  const { calls } = recordGame(
    setup,
    () => eye.look(),
    (w) => (eye = watch(w)),
  );
  // Not the time it takes: the same games would not be played on every machine.
  return { seen: eye.seen, cost: calls.byteLength };
}

it('the games of `pnpm repetir --contra` go through every situation', { timeout: 60_000 }, () => {
  const games = new Map(GAMES.map((setup) => [nameOf(setup), setup]));
  expect(games.size).toBe(GAMES.length);
  const clipped = clippedNumbers();
  const { missing, notes } = reachAll(byStyle(GAMES), SITUATIONS, readNotes(), (name) => play(games.get(name)!));
  mkdirSync(FOLDER, { recursive: true });
  writeFileSync(NOTES, JSON.stringify(notes));
  // If a change of rules leaves one out, change or add games in GAMES until they reach it: without them, `IGUAL` says
  // nothing about that rule.
  expect(missing).toEqual([]);
  // Each of their snapshots has been written: everything fitted in its place.
  expect(clippedNumbers()).toBe(clipped);
});
