import { globSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { outdated } from './arte/pack.ts';
import { FONT, LETTERS, cutFont } from './font.ts';

/** Otherwise, put it in LETTERS (scripts/font.ts) and run `pnpm letras`. */
it('has every letter that the game writes', () => {
  const texts = globSync([
    'packages/client/index.html',
    'packages/client/src/**/*.{ts,css}',
    'packages/shared/src/**/*.ts',
  ]).flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      // What a whole line explains to whoever reads the code is not read in the game.
      .map((line, i) => ({ at: `${file}:${i + 1}`, line: /^\s*(\/\/|\/?\*)/.test(line) ? '' : line })),
  );
  expect(texts.length).toBeGreaterThan(10_000);
  const others = texts.flatMap(({ at, line }) =>
    Array.from(line)
      .filter((c) => !LETTERS.includes(c))
      .map((c) => `${c} ${at}`),
  );
  expect(others).toEqual([]);
});

/** Otherwise, run `pnpm letras`. */
it('is what comes out of the font that it was cut from', async () => {
  expect(outdated(await cutFont(), FONT)).toEqual([]);
});
