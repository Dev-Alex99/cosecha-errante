import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SOUND_NAMES, type Manifest } from '../../packages/client/src/sound/sounds.ts';

const SET = resolve(import.meta.dirname, '../../packages/client/src/sound/set');
const FORMATS = ['webm', 'm4a'];
/** Who made each recording and under what licence. */
const CREDITS = 'licencias.csv';
/** What comes before a loop is mixed into its end, so there has to be something. In seconds. */
const BEFORE_LOOP = 0.02;

/** The recorded sounds of the game, if there are any. */
export const readManifest = (): Manifest | null =>
  existsSync(join(SET, 'manifest.json'))
    ? (JSON.parse(readFileSync(join(SET, 'manifest.json'), 'utf8')) as Manifest)
    : null;

export const listSet = (): string[] => (existsSync(SET) ? readdirSync(SET) : []);

/** What is wrong with a set. A wrong name would never sound, and nobody would hear that it does not. */
export function problemsOf({ files, sounds, loops }: Manifest, onDisk: readonly string[]): string[] {
  const problems: string[] = [];
  const names = new Set<string>(SOUND_NAMES);
  for (const file of files)
    for (const format of FORMATS) if (!onDisk.includes(`${file}.${format}`)) problems.push(`falta ${file}.${format}`);
  for (const file of onDisk) {
    const [name, format] = file.split('.');
    if (FORMATS.includes(format) && !files.includes(name)) problems.push(`${file} sobra: el manifiesto no lo nombra`);
  }
  if (!onDisk.includes(CREDITS)) problems.push(`falta ${CREDITS}, con el autor, el origen y la licencia de cada toma`);
  for (const [name, { pack, takes }] of Object.entries(sounds)) {
    if (!names.has(name)) problems.push(`${name}: el juego no tiene ese sonido`);
    if (!files.includes(pack)) problems.push(`${name}: el archivo ${pack} no está en la lista`);
    if (takes.length === 0) problems.push(`${name}: no tiene tomas`);
  }
  for (const [file, { from, to, beat }] of Object.entries(loops)) {
    if (!files.includes(file)) problems.push(`${file}: el archivo no está en la lista`);
    if (from < BEFORE_LOOP || to <= from) problems.push(`${file}: el bucle va de ${from} a ${to} s`);
    // Or it would lose the beat each time it starts again.
    const bars = beat > 0 ? (to - from) / beat : 0;
    if (Math.abs(bars - Math.round(bars)) > 1e-3) problems.push(`${file}: en el bucle no caben pulsos enteros`);
  }
  return problems;
}
