import { createHash } from 'node:crypto';
import { globSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { deserialize, serialize } from 'node:v8';
import type { RunResult } from '../../packages/shared/test/run.ts';
import { MOST_PARTS, closePart, openPart, readPart, readParts, type Part } from '../share/parts.ts';
import { SHARED, deal, playGames, teamsOf, type Play, type Settings } from './run.ts';

// The same command runs on several machines, each one with a part of its games, and once more to tell them. Only who
// plays changes, so what is told is what a single machine would have said, with its margins from all the games.

/** Where each part is left. */
export const PARTS = '.verify/partidas';

/** In how many parts, for the machines. */
export const PLAN = '.verify/reparto.json';
/** Machines at once among all the orders, each with its own line: a merge needs six of the others. */
export const SLOTS = 7;
/** What a part takes, more or less. Whoever comes later waits for one of these and not for a whole order. */
const PART_SECONDS = 600;
/** What a game costs a machine of CI, by how many play it. Some strategies cost half of it, and others, twice. */
const GAME_SECONDS = [0.1, 0.2, 0.25, 0.4];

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

/**
 * The parts of something that costs that, and the line that each one waits in, one after another. `first` says where they
 * start: if all the orders did in the same one, those of a single part would wait for each other.
 */
export function shareOut(seconds: number, first: number): { part: number; of: number; slot: number }[] {
  const of = Math.min(MOST_PARTS, Math.max(1, Math.ceil(seconds / PART_SECONDS)));
  return Array.from({ length: of }, (_, i) => ({ part: i + 1, of, slot: ((first + i) % SLOTS) + 1 }));
}

/** Plays nothing: it leaves in `PLAN` how the games are shared out, as the matrix of a workflow. */
function plan(run: string): Player {
  if (!/^\d+$/.test(run)) throw new Error(`--repartir: "${run}" no vale; usa el número de la ejecución`);
  let seconds = 0;
  return {
    async play(settings) {
      const teams = await teamsOf(settings);
      for (const { players } of teams) seconds += settings.games * GAME_SECONDS[players - 1];
      return teams;
    },
    end() {
      mkdirSync('.verify', { recursive: true });
      // Three apart: two orders in a row do not start side by side.
      writeFileSync(PLAN, JSON.stringify({ include: shareOut(seconds, Number(run) * 3) }));
    },
  };
}

/** Plays a part of each round and leaves it in `folder`. */
function playPart(part: Part, folder: string): Player {
  const place = openPart(part, folder),
    rounds: string[] = [];
  return {
    async play(settings) {
      const round = rounds.push(identify(settings)) - 1;
      // Nobody else is using a machine of CI.
      const workers = process.env['CI'] ? availableParallelism() : settings.workers;
      // A game costs more with some teams than with others: each part has some of all of them, and of all the seeds.
      const played = await playGames(
        { ...settings, workers },
        (game, team) => (game + team + round) % part.of === part.n - 1,
      );
      writeFileSync(join(place, `${round}.bin`), serialize(played));
      return teamsOf(settings);
    },
    end: () => closePart(place, part, rounds),
  };
}

/** Plays nothing: the games are those of the parts that are in `folder`. Without all of them there is nothing to tell. */
function joinGames(folder: string): Player {
  /** Of each one, what each round was about. */
  const parts = readParts<string[]>(folder, 'tabla');
  let rounds = 0;
  return {
    async play(settings) {
      const round = rounds++,
        asked = identify(settings),
        other = parts.find(({ about }) => about[round] !== asked);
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

/** What says that a command does not play all of its games here. */
export interface Sharing {
  parte?: string;
  juntar?: string;
  repartir?: string;
}

/** Who plays, by what the command says: one of those of `Sharing` or, without them, `here`. */
export function choosePlayer({ parte, juntar, repartir }: Sharing, here: Play): Player {
  if ([parte, juntar, repartir].filter((value) => value !== undefined).length > 1)
    throw new Error('--parte, --juntar y --repartir no valen juntos');
  if (repartir !== undefined) return plan(repartir);
  if (juntar !== undefined) return joinGames(juntar);
  return parte === undefined ? { play: here, end: null } : playPart(readPart(parte), PARTS);
}
