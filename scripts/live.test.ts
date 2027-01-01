import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { LIVE_PARTS } from './files.mjs';

/**
 * The game as people have it, with the real clock (scripts/ver/live.ts). Most of what these tests take is waiting, and only
 * the tests of one file wait at the same time.
 */
for (const name of LIVE_PARTS.live) await import(`./live/${name}.ts`);

it('leaves none of its parts out, here or in live-menu.test.ts: Vitest only looks for *.test.ts', () => {
  const files = readdirSync(join(import.meta.dirname, 'live')).map((file) => file.replace(/\.ts$/, ''));
  expect(Object.values(LIVE_PARTS).flat().toSorted()).toEqual(files.toSorted());
});
