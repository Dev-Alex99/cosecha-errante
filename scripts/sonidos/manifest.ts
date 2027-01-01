import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, parse, resolve } from 'node:path';
import { OCCASIONS, SOUND_NAMES, type Format, type Manifest } from '../../packages/client/src/sound/sounds.ts';
import { JOIN } from '../../packages/client/src/sound/tape.ts';
import { split } from './split.ts';

const SET = resolve(import.meta.dirname, '../../packages/client/src/sound/set');
const FORMATS = ['webm', 'm4a'] as const satisfies Format[];
/** Who made each recording and under what licence. */
const CREDITS = 'licencias.csv';

/** The recorded sounds of the game, if there are any. */
export const readManifest = (): Manifest | null =>
  existsSync(join(SET, 'manifest.json'))
    ? (JSON.parse(readFileSync(join(SET, 'manifest.json'), 'utf8')) as Manifest)
    : null;

/** What each file takes, in bytes. */
export const listSet = (): Map<string, number> =>
  new Map((existsSync(SET) ? readdirSync(SET) : []).map((file) => [file, statSync(join(SET, file)).size]));

/** Puts a loop in the set, in as many parts as it needs. The manifest already says how it is mixed. */
export function addLoop(path: string, from: number, to: number): string {
  const { name, ext } = parse(path);
  const manifest = readManifest();
  const loop = manifest?.loops[name];
  if (!manifest || !loop) throw new Error(`${name}: antes hay que ponerlo en "loops", en manifest.json`);
  const { bytes, parts } = split(path, from, to);
  const loops = {
    ...manifest.loops,
    [name]: { ...loop, seconds: to - from, parts: { ...loop.parts, [ext.slice(1)]: parts } },
  };
  writeFileSync(join(SET, name + ext), bytes);
  writeFileSync(join(SET, 'manifest.json'), JSON.stringify({ ...manifest, loops }, null, 2));
  return `${name}${ext}: ${parts.length} partes, ${Math.round(bytes.length / 1000)} kB`;
}

/** What is wrong with a set. A wrong name would never sound, and nobody would hear that it does not. */
export function problemsOf({ files, sounds, loops }: Manifest, onDisk: ReadonlyMap<string, number>): string[] {
  const problems: string[] = [];
  const names = new Set<string>(SOUND_NAMES);
  for (const [file, occasion] of Object.entries(files)) {
    // Nobody would ever ask for it.
    if (!OCCASIONS.includes(occasion)) problems.push(`${file}: no dice cuándo hace falta (${OCCASIONS.join(', ')})`);
    for (const format of FORMATS) if (!onDisk.has(`${file}.${format}`)) problems.push(`falta ${file}.${format}`);
  }
  for (const file of onDisk.keys()) {
    const [name, format] = file.split('.');
    if (FORMATS.some((one) => one === format) && !(name in files))
      problems.push(`${file} sobra: el manifiesto no lo nombra`);
  }
  if (!onDisk.has(CREDITS)) problems.push(`falta ${CREDITS}, con el autor, el origen y la licencia de cada toma`);
  for (const [name, { pack, takes }] of Object.entries(sounds)) {
    if (!names.has(name)) problems.push(`${name}: el juego no tiene ese sonido`);
    if (!(pack in files)) problems.push(`${name}: el archivo ${pack} no está en la lista`);
    if (takes.length === 0) problems.push(`${name}: no tiene tomas`);
  }
  // Each recording is of one sound: what two of them share is a take that says another place, or lasts too long.
  const all = Object.entries(sounds).flatMap(([name, { pack, takes }]) =>
    takes.map(([from, seconds], i) => ({ name, take: i + 1, pack, from, end: from + seconds })),
  );
  for (const [i, one] of all.entries())
    for (const other of all.slice(i + 1))
      if (one.pack === other.pack && one.from < other.end && other.from < one.end)
        problems.push(`${one.name}: su toma ${one.take} pisa la ${other.take} de ${other.name}, en ${one.pack}`);
  for (const [file, { seconds, beat, parts }] of Object.entries(loops)) {
    if (!(file in files)) problems.push(`${file}: el archivo no está en la lista`);
    // Or it would lose the beat each time it starts again.
    const beats = beat > 0 ? seconds / beat : 0;
    if (Math.abs(beats - Math.round(beats)) > 1e-3) problems.push(`${file}: en el bucle no caben pulsos enteros`);
    for (const format of FORMATS) {
      const all = parts[format].reduce((sum, [bytes]) => sum + bytes, 0),
        size = onDisk.get(`${file}.${format}`);
      if (size !== undefined && size !== all) problems.push(`${file}.${format}: sus partes no suman lo que ocupa`);
      // Each one fades in over what comes before its place.
      if (parts[format].some(([, lead]) => lead < JOIN))
        problems.push(`${file}.${format}: una parte no trae nada antes`);
    }
  }
  return problems;
}
