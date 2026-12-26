// `pnpm equilibrio`: bots play whole games with fixed seeds, each team with one strategy. It says who wins and what they
// use, fails when a result leaves its band, and prints a hash of everything that happened, which stays the same as long
// as the game does.
import { parseArgs } from 'node:util';
import { Difficulty, MAX_PLAYERS } from '../packages/shared/src/index.ts';
import type { StrategyName } from '../packages/shared/test/strategies.ts';
import { BANDS, BANDS_ORIGIN } from './equilibrio/bands.ts';
import { alarms, judge } from './equilibrio/compare.ts';
import { bandsTable, movesReport, people, show, usageTable, winsTable } from './equilibrio/report.ts';
import { hashAll, playAll, loadStrategies, type Settings, type Team } from './equilibrio/run.ts';
import { extractBots, warnings } from './equilibrio/versions.ts';

const STRATEGIES = Object.keys((await loadStrategies()).STRATEGIES) as StrategyName[];
const USAGE = `uso: pnpm equilibrio [--contra <commit>] [--partidas 15] [--estrategias a,b] [--jugadores 1,4]
                     [--dificultad normal|alta] [--procesos 3] [--hash <uno anterior>]
Cada equipo de bots juega esas partidas (de 5 a 2000), siempre con las mismas semillas y con una sola estrategia:
${STRATEGIES.join(', ')} (packages/shared/test/strategies.ts).
--contra juega también con las reglas y los bots de ese commit, y dice qué cifras cambian más de lo que explica el azar.
--hash falla si alguna partida ya no es idéntica, bit a bit. Usa las mismas opciones que cuando copiaste el hash.
Falla si el azar no explica que un resultado de "medio" salga de su banda (scripts/equilibrio/bands.ts, solo en la
dificultad normal), que una regla fija gane más que "adaptativa" o que ignorar la granja ("sinGranja") gane.
En la normal casi todas las que cuidan la granja ganan siempre: para compararlas, --dificultad alta.
Con más partidas, detecta cambios más pequeños.`;

const DIFFICULTIES = { normal: Difficulty.Normal, alta: Difficulty.Hard };

interface Options extends Settings {
  strategies: StrategyName[];
  hash: string | undefined;
  against: string | undefined;
}

function read(): Options {
  const { values } = parseArgs({
    options: {
      partidas: { type: 'string', default: '15' },
      procesos: { type: 'string', default: '3' },
      estrategias: { type: 'string', default: STRATEGIES.join() },
      jugadores: { type: 'string', default: Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).join() },
      dificultad: { type: 'string', default: 'normal' },
      hash: { type: 'string' },
      contra: { type: 'string' },
    },
  });
  const whole = (value: string, min: number, max: number, what: string): number => {
    const n = Number(value);
    if (!/^\d+$/.test(value) || n < min || n > max)
      throw new Error(`${what}: "${value}" no vale; usa un entero de ${min} a ${max}`);
    return n;
  };
  if (values.hash !== undefined && !/^[0-9a-f]{12}$/.test(values.hash))
    throw new Error(`--hash: "${values.hash}" no es un hash de este comando`);
  if (!Object.hasOwn(DIFFICULTIES, values.dificultad))
    throw new Error(`--dificultad: "${values.dificultad}" no existe; hay ${Object.keys(DIFFICULTIES).join(', ')}`);
  const wanted = [...new Set(values.estrategias.split(','))];
  for (const name of wanted)
    if (!(STRATEGIES as string[]).includes(name))
      throw new Error(`--estrategias: "${name}" no existe; hay ${STRATEGIES.join(', ')}`);
  return {
    games: whole(values.partidas, 5, 2000, '--partidas'),
    // The machine is shared: three at most.
    workers: whole(values.procesos, 1, 3, '--procesos'),
    strategies: STRATEGIES.filter((name) => wanted.includes(name)),
    players: [...new Set(values.jugadores.split(','))]
      .map((n) => whole(n, 1, MAX_PLAYERS, '--jugadores'))
      .toSorted((a, b) => a - b),
    difficulty: DIFFICULTIES[values.dificultad as keyof typeof DIFFICULTIES],
    hash: values.hash,
    against: values.contra,
  };
}

/** The same games with the rules and the bots of another commit. */
async function playBefore(against: string, settings: Options): Promise<Team[]> {
  const base = extractBots(against);
  for (const warning of warnings(base)) console.log(`AVISO: ${warning}`);
  const known = Object.keys((await loadStrategies(base.shared)).STRATEGIES);
  const strategies = settings.strategies.filter((name) => known.includes(name));
  if (strategies.length === 0) throw new Error(`ninguna de esas estrategias existe en ${against}`);
  return playAll({ ...settings, strategies, shared: base.shared });
}

async function run(options: Options): Promise<boolean> {
  const before = options.against === undefined ? null : await playBefore(options.against, options);
  const teams = await playAll(options);
  if (teams.length === 0) throw new Error('ninguna de esas estrategias se juega con ese número de jugadores');
  if (before) console.log(`${movesReport(before, teams)}\n`);
  else if (teams.some(({ strategy }) => strategy !== 'medio')) {
    console.log(`${winsTable(teams)}\n▲ gana más que adaptativa, ▼ gana menos: solo cuando el azar no lo explica\n`);
    console.log(`${usageTable(teams)}\n`);
  }

  const rows = options.difficulty === Difficulty.Normal ? judge(teams, BANDS) : [];
  if (rows.length > 0) console.log(`${bandsTable(rows)}\nbandas: ${BANDS_ORIGIN}\n`);
  const problems = rows
    .filter((r) => !r.ok)
    .map((r) => `${people(r.players)} · ${r.metric} ${show(r)} fuera de la banda ${r.band.join('-')}`);
  problems.push(...alarms(teams));
  const hash = hashAll(teams);
  if (options.hash !== undefined && options.hash !== hash)
    problems.push(
      `el hash era ${options.hash} y ahora es ${hash}: cambiaron el juego, los bots, los escenarios o las opciones`,
    );
  for (const problem of problems) console.log(`FALLO ${problem}`);
  const bytes = Math.max(...teams.flatMap(({ games }) => games.map((game) => game.maxBytes)));
  console.log(
    `${problems.length === 0 ? 'ok ' : ''}hash ${hash} · ${options.games} partidas por equipo · ` +
      `media ±margen del 95% · snapshot máximo ${bytes} bytes`,
  );
  return problems.length === 0;
}

/** Says what went wrong, and how to use the command when that is the reason. */
function fail(error: unknown, help = ''): never {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}${help}`);
  process.exit(1);
}

let options: Options;
try {
  options = read();
} catch (error) {
  fail(error, `\n\n${USAGE}`);
}
process.exitCode = (await run(options).catch(fail)) ? 0 : 1;
