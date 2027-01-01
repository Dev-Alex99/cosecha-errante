import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * The game as people have it, with the real clock (scripts/ver/live.ts). Nearly all that these tests take is waiting, and
 * only the tests of one file wait at the same time. The longest first, or one of them would be left alone at the end.
 */
const PARTS = [
  'screen',
  'session',
  'moments',
  'packs',
  'code',
  'lost-code',
  'entering',
  'menus',
  'entrance',
  'epilogue',
  'first-screen',
  'arriving',
  'room',
  'pages',
  'choices',
  'village',
  'gamepad',
  'dawn',
  'ending',
];
for (const name of PARTS) await import(`./live/${name}.ts`);

it('leaves none of its parts out: Vitest only looks for *.test.ts', () => {
  const files = readdirSync(join(import.meta.dirname, 'live')).map((file) => file.replace(/\.ts$/, ''));
  expect(PARTS.toSorted()).toEqual(files.toSorted());
});
