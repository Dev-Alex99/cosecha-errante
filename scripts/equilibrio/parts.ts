import { createHash } from 'node:crypto';
import { existsSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import type { RunResult } from '../../packages/shared/test/run.ts';
import { SHARED, deal, playGames, teamsOf, type Play, type Settings } from './run.ts';

// The same command runs on several machines, each one with a part of its games, and once more to tell them. Only who
// plays changes, so what is told is what a single machine would have said, with its margins from all the games.

/** Where each part is left. */
export const PARTS = '.verify/partidas';

interface Part {
  n: number;
  of: number;
}
/** What a part says of itself, once it has played all of it. */
interface Label extends Part {
  /** What each round was about. */
  rounds: string[];
}
const LABEL = 'parte.json';

export interface Player {
  play: Play;
  /** Null if there is something to tell. If not, for when everything has been played. */
  end: (() => void) | null;
}

/** All that decides the games of some settings: with the same, any machine plays the same ones. */
function identify(settings: Settings): string {
  const { shared = SHARED } = settings;
  const rules = createHash('sha256');
  for (const file of globSync('{src,test}/**/*.ts', { cwd: shared }).toSorted())
    rules.update(`${file}\0`).update(readFileSync(join(shared, file)));
  // Neither where the rules are nor how many play at once: those are of each machine, and JSON leaves them out.
  return JSON.stringify({ ...settings, workers: undefined, shared: undefined, rules: rules.digest('hex') });
}

/** Plays a part of each round and leaves it in `folder`. */
function playPart({ n, of }: Part, folder: string): Player {
  const place = join(folder, `parte-${n}-de-${of}`),
    rounds: string[] = [];
  rmSync(place, { recursive: true, force: true });
  mkdirSync(place, { recursive: true });
  return {
    async play(settings) {
      const round = rounds.push(identify(settings)) - 1;
      // Nobody else is using a machine of CI.
      const workers = process.env['CI'] ? availableParallelism() : settings.workers;
      // A game costs more with some teams than with others: each part has some of all of them, and of all the seeds.
      const played = await playGames({ ...settings, workers }, (game, team) => (game + team + round) % of === n - 1);
      writeFileSync(join(place, `${round}.bin`), serialize(played));
      return teamsOf(settings);
    },
    end: () => writeFileSync(join(place, LABEL), JSON.stringify({ n, of, rounds } satisfies Label)),
  };
}

/** Plays nothing: the games are those of the parts that are in `folder`. Without all of them there is nothing to tell. */
function joinParts(folder: string): Player {
  const parts = (existsSync(folder) ? readdirSync(folder) : [])
    .map((name) => join(folder, name))
    .filter((place) => existsSync(join(place, LABEL)))
    .map((place) => ({ place, ...(JSON.parse(readFileSync(join(place, LABEL), 'utf8')) as Label) }));
  if (parts.length === 0) throw new Error(`no ha llegado ninguna parte a ${folder}: sin ellas no hay tabla`);
  const [{ of }] = parts;
  if (parts.some((part) => part.of !== of)) throw new Error(`en ${folder} hay partes de repartos distintos`);
  const missing = Array.from({ length: of }, (_, i) => i + 1).filter((n) => parts.every((part) => part.n !== n));
  if (missing.length > 0) throw new Error(`de las ${of} partes faltan: ${missing.join(', ')}. Sin ellas no hay tabla`);
  let rounds = 0;
  return {
    async play(settings) {
      const round = rounds++,
        asked = identify(settings),
        other = parts.find((part) => part.rounds[round] !== asked);
      if (other) throw new Error(`la parte ${other.n} jugó con otras reglas u otras opciones`);
      const teams = await teamsOf(settings);
      const results = new Map(
        parts.flatMap(({ place }) => [
          ...(deserialize(readFileSync(join(place, `${round}.bin`))) as Map<number, RunResult>),
        ]),
      );
      const all = settings.games * teams.length;
      if (results.size !== all) throw new Error(`han llegado ${results.size} partidas de ${all}: así no hay tabla`);
      return deal(teams, results);
    },
    end: null,
  };
}

/** Who plays, by what the command says: `--parte 1/8`, `--juntar <folder>` or, without them, `here`. */
export function choosePlayer({ parte, juntar }: { parte?: string; juntar?: string }, here: Play): Player {
  if (juntar !== undefined) {
    if (parte !== undefined) throw new Error('--parte no vale con --juntar');
    return joinParts(juntar);
  }
  if (parte === undefined) return { play: here, end: null };
  const [, n, of] = (/^([1-9]\d?)\/([1-9]\d?)$/.exec(parte) ?? []).map(Number);
  if (!(n <= of)) throw new Error(`--parte: "${parte}" no vale; usa, por ejemplo, 1/8`);
  return playPart({ n, of }, PARTS);
}

const COMMANDS = ['equilibrio', 'objetivos'];

/**
 * An order as somebody writes it in a field, in the words that a shell would make of it: "a; b" is a single one. No shell
 * ever reads it.
 */
export function readOrder(text: string): string[] {
  const words = (text.match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) ?? []).map((word) =>
    word.replaceAll(/"([^"]*)"|'([^']*)'/g, (_, double?: string, single?: string) => double ?? single ?? ''),
  );
  if (/["']/.test(text.replaceAll(/"[^"]*"|'[^']*'/g, ''))) throw new Error('la orden tiene unas comillas sin cerrar');
  if (!COMMANDS.includes(words[0]))
    throw new Error(`"${words[0] ?? ''}" no vale; la orden empieza por ${COMMANDS.join(' o ')}, sin pnpm`);
  // Here they are what each machine is told, not what somebody asks for.
  const own = words.find((word) => /^--(parte|juntar)(=|$)/.test(word));
  if (own) throw new Error(`${own} lo pone el flujo: en la orden no vale`);
  return words;
}
