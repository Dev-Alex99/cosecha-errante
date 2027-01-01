import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';
import { deserialize, serialize } from 'node:v8';
import { readRecording, writeRecording, type RecordingFile } from '../../packages/server/src/recordings.ts';
import { TICK_RATE } from '../../packages/shared/src/index.ts';
import { closePart, isMine, openPart, readPart, readParts, type Part } from '../share/parts.ts';
import { compare, play, type Comparison } from './compare.ts';
import { OUT, ROOT, extract, findCommit, isBehind, loadVersion, type Version } from './versions.ts';

/** Where each part is left. */
export const PARTS = join(ROOT, '.verify/partes');

const USAGE = `uso: pnpm repetir --contra <commit>            ¿juega esta copia igual que ese commit?
                    [--parte 1/4 | --juntar <carpeta>]
     pnpm repetir <archivo> [--contra <commit>]  repite una partida grabada

--contra graba partidas de bots con el código de ese commit, las repite con el de esta copia, con sus cambios sin
guardar, y tras cada tick compara el estado y lo que el cliente lee del snapshot. Si difieren, dice el primer tick y los
campos, y termina con 1.
Con un archivo, compara solo esa partida. Sin --contra, la repite con esta copia y muestra el hash del estado.
Para demostrar que reorganizar el código no cambia el juego: pnpm repetir --contra origin/main
--parte juega solo la primera de cuatro partes de esas partidas y la deja en .verify/partes; --juntar no juega nada: dice lo
que han visto todas las que hay en esa carpeta. Lo hace la CI, sin ocupar esta máquina:
gh workflow run comparar.yml -f rama=<rama> -f orden='repetir --contra origin/main'`;

const SHOWN = 6;

interface Game extends RecordingFile {
  name: string;
}

const seconds = (ticks: number): string => (ticks / TICK_RATE).toFixed(1);
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

function readGame(path: string): Game {
  try {
    return { name: path, ...readRecording(path) };
  } catch (error) {
    throw new Error(`no se puede leer ${path}: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
}

/** What the tests change. The command line cannot reach it. */
export interface Lab {
  /** Plays only the first games of the list. */
  games?: number;
  parts?: string;
}

export interface Report {
  ok: boolean;
  text: string;
}

type Say = (line: string) => void;

function describe({ code, recording }: Game, say: Say): void {
  say(`grabada con el código ${code}, semilla ${recording.seed}`);
  if (!recording.complete) say('AVISO: la partida superó el límite de tamaño y le falta el final');
}

const EMPTY = 'FALLO: la grabación no tiene ningún tick, así que no demuestra nada';

function replay(game: Game, here: Version, say: Say): boolean {
  describe(game, say);
  const { tick, ticks, hash, error } = play(here, game.recording);
  if (error !== null) say(`FALLO en el tick ${tick}: ${error}`);
  if (error === null && ticks === 0) {
    say(EMPTY);
    return false;
  }
  say(`${error === null ? 'ok ' : ''}hash ${hash} · ${plural(ticks, 'tick')} (${seconds(ticks)} s de juego)`);
  return error === null;
}

function report(game: Game, { tick, ticks, differences, onlyBase, error }: Comparison, say: Say): void {
  if (differences.length > 0) {
    say(`primera diferencia: ${game.name}, tick ${tick} (a los ${seconds(ticks)} s)`);
    const rows = [{ field: 'campo', base: 'base', here: 'esta copia' }, ...differences.slice(0, SHOWN)];
    const width = (key: 'field' | 'base'): number => Math.max(...rows.map((row) => row[key].length));
    for (const { field, base, here } of rows)
      say(`  ${field.padEnd(width('field'))}  ${base.padEnd(width('base'))}  ${here}`);
    if (differences.length > SHOWN) say(`  y ${plural(differences.length - SHOWN, 'campo')} más`);
  } else if (onlyBase.size === 0 && error !== null) say(`las dos versiones fallan igual: ${error}`);
}

/** A game that both versions have played. */
interface Played {
  game: Game;
  result: Comparison;
}

function conclude(results: Played[], commit: string, say: Say): boolean {
  const parted = results.filter(({ result }) => result.differences.length > 0);
  // The one that parts first is the shortest to study.
  const first = parted.toSorted((a, b) => a.result.ticks - b.result.ticks)[0] ?? results[0];
  report(first.game, first.result, say);

  const gone = new Set(results.flatMap(({ result }) => [...result.onlyBase]));
  const added = new Set(results.flatMap(({ result }) => [...result.onlyHere]));
  if (gone.size > 0) say(`campos que esta copia ya no tiene, sin comparar: ${[...gone].join(', ')}`);
  if (added.size > 0) say(`campos nuevos, sin comparar: ${[...added].join(', ')}`);

  const total = plural(results.length, 'partida');
  if (parted.length > 0) {
    if (results.length > 1) {
      mkdirSync(OUT, { recursive: true });
      const path = join(OUT, 'diferencia.json');
      writeRecording(path, first.game);
      say(`para repetir solo esa: pnpm repetir ${relative(ROOT, path)} --contra ${commit.slice(0, 12)}`);
    }
    say(`DISTINTO en ${parted.length} de ${total}`);
    return false;
  }
  const empty = results.filter(({ result }) => result.ticks === 0).length;
  if (empty > 0) {
    say(`${EMPTY} (${empty} de ${total})`);
    return false;
  }
  const ticks = results.reduce((sum, { result }) => sum + result.ticks, 0);
  const all = results.map(({ result }) => result.hash).join();
  const hash = createHash('sha256').update(all).digest('hex').slice(0, 12);
  const played = `${total} · ${plural(ticks, 'tick')} · hash ${hash}`;
  say(gone.size > 0 ? `INCOMPLETO: igual en lo demás · ${played}` : `ok IGUAL en cada tick · ${played}`);
  return gone.size === 0;
}

const nameOf = ({ players, seed, style, restarted, seeds }: Version['GAMES'][number]): string =>
  `${style}, ${players === 1 ? '1 jugador' : `${players} jugadores`}, semilla ${seed}${restarted ? ', tras reiniciar' : ''}${seeds ? `, con los cultivos ${seeds.join(', ')}` : ''}`;

/** What a part says of itself: with the same `asked`, any machine plays and compares the same. */
interface About {
  asked: string;
}
const RESULTS = 'partidas.bin';

const identify = (commit: string, names: readonly string[]): string =>
  JSON.stringify({ base: commit, here: findCommit('HEAD'), names });

/** What all the parts have seen, in the order in which a single machine would have played. */
function joinResults(folder: string, commit: string, names: readonly string[]): Played[] {
  const parts = readParts<About>(folder, 'veredicto', (part) => `${part.n} (${names.filter(isMine(part)).join('; ')})`);
  const asked = identify(commit, names),
    other = parts.find(({ about }) => about.asked !== asked);
  if (other) throw new Error(`la parte ${other.n} comparó otras versiones u otras partidas`);
  const all = parts.flatMap(({ place }) => deserialize(readFileSync(join(place, RESULTS))) as Played[]);
  return names.map((name) => {
    const seen = all.filter(({ game }) => game.name === name);
    if (seen.length !== 1) throw new Error(`${name}: ha llegado ${seen.length} veces, así que no hay veredicto`);
    return seen[0];
  });
}

async function run(argv: string[], lab: Lab, say: Say): Promise<boolean> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { contra: { type: 'string' }, parte: { type: 'string' }, juntar: { type: 'string' } },
  });
  if (positionals.length > 1 || (positionals.length === 0 && values.contra === undefined))
    throw new Error(`hace falta un archivo o --contra\n\n${USAGE}`);
  const { parte, juntar } = values;
  if (parte !== undefined && juntar !== undefined) throw new Error('--parte no vale con --juntar');
  if ((parte ?? juntar) !== undefined && (positionals.length > 0 || values.contra === undefined))
    throw new Error('--parte y --juntar solo valen con --contra, y sin archivo');
  const part: Part | null = parte === undefined ? null : readPart(parte);
  const file = positionals.length === 1 ? readGame(positionals[0]) : null;
  const here = await loadVersion(join(ROOT, 'packages/shared'));
  if (values.contra === undefined) return replay(file!, here, say);

  const commit = findCommit(values.contra);
  const base = await loadVersion(extract(commit));
  if (isBehind(commit))
    say(`AVISO: a esta rama le faltan cambios de ${values.contra}; una diferencia puede venir de ellos`);
  if (file) {
    describe(file, say);
    return conclude([{ game: file, result: compare(base, here, file.recording) }], commit, say);
  }
  const setups = base.GAMES.slice(0, lab.games),
    names = setups.map(nameOf);
  if (juntar !== undefined) return conclude(joinResults(juntar, commit, names), commit, say);
  const played = (part ? setups.filter(isMine(part)) : setups).map((setup): Played => {
    const since = performance.now();
    const game = { name: nameOf(setup), code: commit, recording: base.recordGame(setup) };
    const result = compare(base, here, game.recording);
    // How long each one takes is how they should be shared out.
    if (part) say(`${game.name} · ${((performance.now() - since) / 1000).toFixed(1)} s`);
    return { game, result };
  });
  if (!part) return conclude(played, commit, say);
  const place = openPart(part, lab.parts ?? PARTS);
  writeFileSync(join(place, RESULTS), serialize(played));
  closePart<About>(place, part, { asked: identify(commit, names) });
  say(`parte ${part.n} de ${part.of}: ${plural(played.length, 'partida')}`);
  return true;
}

/** Plays recorded games again. With --contra, says the first tick and the fields where another version differs. */
export async function repetir(argv: string[], lab: Lab = {}): Promise<Report> {
  const lines: string[] = [];
  let ok = false;
  try {
    ok = await run(argv, lab, (line) => lines.push(line));
  } catch (error) {
    lines.push(`error: ${error instanceof Error ? error.message : String(error)}`);
  }
  return { ok, text: lines.join('\n') };
}
