// `pnpm letras`: cuts the font down to what the game writes. The menu waits for it, and whole it was a tenth of the start.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import subsetFont from 'subset-font';
import { outdated, save } from './arte/pack.ts';

/** What the game writes. Anything else, such as the name of a player, comes from a second file that is only asked for then. */
export const LETTERS = `${String.fromCodePoint(...Array.from({ length: 95 }, (_, i) => 32 + i))}áéíóúüñÁÉÍÓÚÜÑ¡¿«»·…—−`;
export const FONT = join(import.meta.dirname, '../packages/client/src/font');

const SOURCE = '@fontsource/jersey-15';
/**
 * Without the instructions that fit each letter to the points of an old screen, which were two thirds of the file, nor
 * the other shapes of the numbers, that nobody asks for.
 */
const LIGHT = { targetFormat: 'woff2', noHinting: true, keepFeatures: ['ccmp', 'mark'] } as const;

const rangeOf = (letters: string): string =>
  Array.from(letters, (letter) => letter.codePointAt(0)!)
    .sort((a, b) => a - b)
    .reduce<[number, number][]>((runs, code) => {
      const last = runs.at(-1);
      if (last?.[1] === code - 1) last[1] = code;
      else runs.push([code, code]);
      return runs;
    }, [])
    .map((run) => `U+${[...new Set(run)].map((code) => code.toString(16).toUpperCase()).join('-')}`)
    .join(', ');

const face = (file: string, range: string): string => `@font-face {
  font-family: 'Jersey 15';
  font-display: swap;
  src: url('./${file}') format('woff2');
  unicode-range: ${range};
}
`;

/** All that goes in `FONT`, by its name. */
export async function cutFont(): Promise<Map<string, Uint8Array>> {
  const from = createRequire(import.meta.url);
  const read = (file: string): Buffer => readFileSync(from.resolve(`${SOURCE}/${file}`));
  const whole = read('files/jersey-15-latin-400-normal.woff2');
  const all = /unicode-range: ([^;]+);/.exec(read('latin-400.css').toString())?.[1];
  if (!all) throw new Error(`${SOURCE} no longer says which letters it has.`);
  // Of the two that have a letter, the browser asks for the last one.
  const css = `/* Made by pnpm letras. */\n${face('jersey-latin.woff2', all)}${face('jersey.woff2', rangeOf(LETTERS))}`;
  return new Map<string, Uint8Array>([
    ['font.css', Buffer.from(css)],
    ['jersey.woff2', await subsetFont(whole, LETTERS, LIGHT)],
    ['jersey-latin.woff2', await subsetFont(whole, null, { ...LIGHT, keepAllGlyphs: true })],
    ['OFL.txt', read('LICENSE')],
  ]);
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { ci: { type: 'boolean' } } });
  const files = await cutFont();
  const stale = values.ci ? outdated(files, FONT) : save(files, FONT);
  if (values.ci && stale.length > 0) {
    console.error(`packages/client/src/font/ no es lo que sale de la fuente (${stale.join(', ')}): pnpm letras.`);
    process.exit(1);
  }
  for (const [name, bytes] of files) console.log(`${name.padEnd(14)} ${(bytes.length / 1000).toFixed(1)} kB`);
}
