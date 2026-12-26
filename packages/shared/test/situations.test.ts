import { expect, it } from 'vitest';
import { GAMES, recordGame } from './games.ts';
import { SITUATIONS, situationsOf } from './situations.ts';

it('the games of `pnpm repetir --contra` go through every situation', { timeout: 60_000 }, () => {
  const missing = new Set(SITUATIONS);
  for (const setup of GAMES) {
    for (const situation of situationsOf(recordGame(setup))) missing.delete(situation);
    if (missing.size === 0) break;
  }
  // If a change of rules leaves one out, change or add games in GAMES until they reach it: without them, `IGUAL` says
  // nothing about that rule.
  expect([...missing]).toEqual([]);
});
