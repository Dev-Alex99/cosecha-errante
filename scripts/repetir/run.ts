import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { parseArgs } from 'node:util';
import { readRecording, writeRecording, type RecordingFile } from '../../packages/server/src/recordings.ts';
import { TICK_RATE } from '../../packages/shared/src/index.ts';
import { compare, play, type Comparison } from './compare.ts';
import { OUT, ROOT, extract, findCommit, isBehind, loadVersion, type Version } from './versions.ts';

const USAGE = `uso: pnpm repetir --contra <commit>            ¿juega esta copia igual que ese commit?
     pnpm repetir <archivo> [--contra <commit>]  repite una partida grabada

--contra graba partidas de bots con el código de ese commit, las repite con el de esta copia, con sus cambios sin
guardar, y tras cada tick compara el estado y lo que el cliente lee del snapshot. Si difieren, dice el primer tick y los
campos, y termina con 1.
Con un archivo, compara solo esa partida. Sin --contra, la repite con esta copia y muestra el hash del estado.
Para demostrar que reorganizar el código no cambia el juego: pnpm repetir --contra origin/main`;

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

function compareAll(games: Game[], base: Version, here: Version, commit: string, say: Say): boolean {
  const results = games.map((game) => ({ game, result: compare(base, here, game.recording) }));
  const parted = results.filter(({ result }) => result.differences.length > 0);
  // The one that parts first is the shortest to study.
  const first = parted.toSorted((a, b) => a.result.ticks - b.result.ticks)[0] ?? results[0];
  report(first.game, first.result, say);

  const gone = new Set(results.flatMap(({ result }) => [...result.onlyBase]));
  const added = new Set(results.flatMap(({ result }) => [...result.onlyHere]));
  if (gone.size > 0) say(`campos que esta copia ya no tiene, sin comparar: ${[...gone].join(', ')}`);
  if (added.size > 0) say(`campos nuevos, sin comparar: ${[...added].join(', ')}`);

  const total = plural(games.length, 'partida');
  if (parted.length > 0) {
    if (games.length > 1) {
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

async function run(argv: string[], lab: Lab, say: Say): Promise<boolean> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { contra: { type: 'string' } },
  });
  if (positionals.length > 1 || (positionals.length === 0 && values.contra === undefined))
    throw new Error(`hace falta un archivo o --contra\n\n${USAGE}`);
  const file = positionals.length === 1 ? readGame(positionals[0]) : null;
  const here = await loadVersion(join(ROOT, 'packages/shared'));
  if (values.contra === undefined) return replay(file!, here, say);

  const commit = findCommit(values.contra);
  const base = await loadVersion(extract(commit));
  if (isBehind(commit))
    say(`AVISO: a esta rama le faltan cambios de ${values.contra}; una diferencia puede venir de ellos`);
  if (file) {
    describe(file, say);
    return compareAll([file], base, here, commit, say);
  }
  const games = base.GAMES.slice(0, lab.games).map((setup) => ({
    name: nameOf(setup),
    code: commit,
    recording: base.recordGame(setup),
  }));
  return compareAll(games, base, here, commit, say);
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
