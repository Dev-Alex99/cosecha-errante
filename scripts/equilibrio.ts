// `pnpm equilibrio`: bots play whole games with fixed seeds, each team with one strategy. It says who wins and what they
// use, fails when a result leaves its band, and prints a hash of everything that happened, which stays the same as long
// as the game does.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  BIOMES,
  BUILDINGS,
  Biome,
  Building,
  DRAWN,
  Difficulty,
  MAX_PLAYERS,
  ROUTE,
  STRETCHES,
  type Route,
} from '../packages/shared/src/index.ts';
import type { StrategyName } from '../packages/shared/test/strategies.ts';
import { BANDS, BANDS_ORIGIN } from './equilibrio/bands.ts';
import { alarms, judge, measureTeam, ofStretches, rivalOf } from './equilibrio/compare.ts';
import { METRIC_NAMES, type Metric } from './equilibrio/metrics.ts';
import { PARTS, choosePlayer, type Player } from './equilibrio/parts.ts';
import {
  VariantsTable,
  bandsTable,
  biomesTable,
  movesReport,
  people,
  show,
  stretchesTable,
  twinNotes,
  usageTable,
  winsTable,
} from './equilibrio/report.ts';
import { SAMPLE, hashAll, hashGames, playAll, loadStrategies, type Settings, type Team } from './equilibrio/run.ts';
import type { Variant } from './equilibrio/variants.ts';
import { extractBots, warnings } from './equilibrio/versions.ts';

const { ASKED, ...strategies } = await loadStrategies();
const STRATEGIES = Object.keys(strategies.STRATEGIES) as StrategyName[];
const USAGE = `uso: pnpm equilibrio [--contra <commit>] [--partidas 15] [--estrategias a,b] [--jugadores 1,4]
                     [--dificultad normal|alta] [--procesos 3] [--semilla 0] [--hash <uno anterior>]
                     [--bioma bosque|volcan|tierras-heladas|sorteo] [--granero 0|1|2|3] [--mirador 0|1] [--taller 0|1|2]
                     [--etapas 1|2|3] [--parte 1/8 | --juntar carpeta | --repartir 1]
     pnpm equilibrio --variante "NIGHT.perDay=20; corn.food=5|6" [--variante ...] [--variantes archivo] [--cifras a,b] [--exacto] [...]
Cada equipo de bots juega esas partidas (de 5 a 2000), siempre con las mismas semillas y con una sola estrategia:
${STRATEGIES.join(', ')} (packages/shared/test/strategies.ts).
Las que empiezan por "primero" solo juegan si las pides: toman de entrada esa mejora del taller, o una vacía
(primeroNada), y se comparan con sinTaller y con --taller 2.
--contra juega también con las reglas y los bots de ese commit, y dice qué cifras cambian más de lo que explica el azar.
--variante prueba otros números sin tocar tus archivos, y --variantes, un conjunto por línea. Con 5|6 se prueban los dos
valores, combinados con los demás. Se escribe el nombre de la constante en config.ts o content/: NIGHT.byTeam[1][2]=5.
Sale una línea por conjunto en cuanto está; --cifras elige qué enseña, y todas quedan en .verify/variantes.tsv.
Si a una estrategia esos números no le cambian nada en ${SAMPLE} partidas con cada número de jugadores, las demás se copian y
su casilla lleva =, sin ▲ ni *: aún podría cambiar hasta un 7% de ellas. --exacto las juega todas.
--semilla juega otras partidas: confirma con otra el conjunto que elijas, porque el mejor de muchos también tuvo suerte.
--bioma juega el viaje entero en uno, y no mira las bandas, que son del viaje de siempre: el bosque y luego los otros, en
el orden que da la semilla (sorteo).
--granero, --mirador y --taller empiezan cada viaje con esos niveles en el pueblo, y tampoco miran las bandas.
--etapas acaba cada partida al salir de esa etapa. Las bandas solo juzgan la primera: con 1 se mira lo mismo en la cuarta
parte del tiempo, y no se enseña lo del resto del viaje.
--parte juega solo la primera de ocho partes de esas partidas y la deja en ${PARTS}; --juntar no juega nada: con las que hay
en esa carpeta dice lo mismo que si se hubieran jugado aquí; --repartir solo cuenta cuántas partes hacen falta. Lo hace la
CI, para lo que aquí tarda más de un par de minutos:
gh workflow run partidas.yml -f rama=<rama> -f orden='equilibrio --partidas 200'.
--hash falla si alguna partida ya no es idéntica, bit a bit. Usa las mismas opciones que cuando copiaste el hash.
Falla si el azar no explica que un resultado de "medio" o "aLoMismo" salga de su banda (scripts/equilibrio/bands.ts, una
lista para cada dificultad), que una regla fija gane más que "adaptativa" o que ignorar la granja ("sinGranja") gane.
En la normal casi todas las que cuidan la granja ganan siempre: para compararlas, --dificultad alta.
Con más partidas, detecta cambios más pequeños.`;

/** Only for those who ask for other numbers: it brings Vite, which takes longer to load than everything else. */
const variantTools = () => import('./equilibrio/variants.ts');

/** `volcan`, `tierras-heladas`... */
const optionOf = ({ name }: { name: string }): string =>
  name.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase().replaceAll(' ', '-');
const ROUTES: Record<string, Route> = {
  ...Object.fromEntries(Object.values(Biome).map((id) => [optionOf(BIOMES[id]), id])),
  sorteo: DRAWN,
};
const DIFFICULTIES = { normal: Difficulty.Normal, alta: Difficulty.Hard };

interface Options extends Settings {
  strategies: StrategyName[];
  difficulty: Difficulty;
  route: Route;
  granary: number;
  stretches: number;
  lookout: number;
  workshop: number;
  hash: string | undefined;
  against: string | undefined;
  player: Player;
  variants: Variant[];
  metrics: Metric[];
}

async function read(): Promise<Options> {
  const { values } = parseArgs({
    options: {
      partidas: { type: 'string', default: '15' },
      procesos: { type: 'string', default: '3' },
      estrategias: { type: 'string', default: STRATEGIES.filter((name) => !ASKED.includes(name)).join() },
      jugadores: { type: 'string', default: Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).join() },
      dificultad: { type: 'string', default: 'normal' },
      bioma: { type: 'string' },
      granero: { type: 'string', default: '0' },
      etapas: { type: 'string', default: String(STRETCHES) },
      mirador: { type: 'string', default: '0' },
      taller: { type: 'string', default: '0' },
      hash: { type: 'string' },
      contra: { type: 'string' },
      semilla: { type: 'string', default: '0' },
      variante: { type: 'string', multiple: true, default: [] },
      variantes: { type: 'string' },
      cifras: { type: 'string', default: 'victorias' },
      exacto: { type: 'boolean', default: false },
      parte: { type: 'string' },
      juntar: { type: 'string' },
      repartir: { type: 'string' },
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
  if (values.bioma !== undefined && !Object.hasOwn(ROUTES, values.bioma))
    throw new Error(`--bioma: "${values.bioma}" no existe; hay ${Object.keys(ROUTES).join(', ')}`);
  const wanted = [...new Set(values.estrategias.split(','))];
  for (const name of wanted)
    if (!(STRATEGIES as string[]).includes(name))
      throw new Error(`--estrategias: "${name}" no existe; hay ${STRATEGIES.join(', ')}`);
  const metrics = [...new Set(values.cifras.split(','))];
  for (const name of metrics)
    if (!(METRIC_NAMES as string[]).includes(name))
      throw new Error(`--cifras: "${name}" no existe; hay ${METRIC_NAMES.join(', ')}`);
  const written = [...values.variante, ...(values.variantes ? [readFileSync(values.variantes, 'utf8')] : [])];
  if (written.length > 0 && (values.contra ?? values.hash) !== undefined)
    throw new Error('las variantes se comparan con tus archivos de ahora: no valen con --contra ni con --hash');
  if (values.contra !== undefined && values.etapas !== String(STRETCHES))
    throw new Error('--etapas no vale con --contra: los bots de otro commit pueden no saber parar');
  if (values.exacto && written.length === 0) throw new Error('--exacto solo vale con --variante o --variantes');
  const variants = written.length > 0 ? (await variantTools()).readVariants(written.join('\n')) : [];
  if (written.length > 0 && variants.length === 0) throw new Error(`${values.variantes}: no hay ninguna variante`);
  return {
    games: whole(values.partidas, 5, 2000, '--partidas'),
    // The machine is shared: three at most.
    workers: whole(values.procesos, 1, 3, '--procesos'),
    strategies: STRATEGIES.filter((name) => wanted.includes(name)),
    players: [...new Set(values.jugadores.split(','))]
      .map((n) => whole(n, 1, MAX_PLAYERS, '--jugadores'))
      .toSorted((a, b) => a - b),
    difficulty: DIFFICULTIES[values.dificultad as keyof typeof DIFFICULTIES],
    route: values.bioma === undefined ? ROUTE : ROUTES[values.bioma],
    granary: whole(values.granero, 0, BUILDINGS[Building.Granary].levels.length, '--granero'),
    stretches: whole(values.etapas, 1, STRETCHES, '--etapas'),
    lookout: whole(values.mirador, 0, BUILDINGS[Building.Lookout].levels.length, '--mirador'),
    workshop: whole(values.taller, 0, BUILDINGS[Building.Workshop].levels.length, '--taller'),
    hash: values.hash,
    against: values.contra,
    seed: whole(values.semilla, 0, 1000, '--semilla'),
    player: choosePlayer(values, playAll),
    exact: values.exacto,
    variants,
    metrics: METRIC_NAMES.filter((name) => (metrics as string[]).includes(name)),
  };
}

/** The same games with the rules and the bots of another commit. */
async function playBefore(against: string, { player, ...settings }: Options): Promise<Team[]> {
  const base = extractBots(against);
  if (settings.route !== Biome.Forest && !existsSync(join(base.shared, 'src/content/biomes')))
    throw new Error(`--bioma: ${against} todavía no tenía biomas y jugaría en el bosque`);
  for (const warning of warnings(base)) console.log(`AVISO: ${warning}`);
  const known = Object.keys((await loadStrategies(base.shared)).STRATEGIES);
  const strategies = settings.strategies.filter((name) => known.includes(name));
  if (strategies.length === 0) throw new Error(`ninguna de esas estrategias existe en ${against}`);
  return player.play({ ...settings, strategies, shared: base.shared });
}

const VARIANTS_DIR = `.verify/variantes-${process.pid}`;
const FIGURES = '.verify/variantes.tsv';

/** Every set of numbers with the same games. A line as soon as each one is played: with dozens, nobody waits for all. */
async function tryVariants({ variants, metrics, player, ...options }: Options): Promise<void> {
  process.on('exit', () => rmSync(VARIANTS_DIR, { recursive: true, force: true }));
  process.on('SIGINT', () => process.exit(130));
  const { VariantMaker } = await variantTools();
  const maker = new VariantMaker(VARIANTS_DIR);
  // All of them first: a mistake in the last one must not be found out after playing the others.
  const copies = variants.map((variant) => ({ ...variant, shared: maker.make(variant) }));
  if (player.end) {
    await player.play(options);
    for (const { shared } of copies) await player.again({ ...options, shared });
    return;
  }
  const figures = [['números', 'estrategia', 'jugadores', 'cifra', 'media', 'desde', 'hasta', 'copiada'].join('\t')];
  const base = await player.play(options);
  const table = new VariantsTable(base, metrics);
  const hash = hashGames(base);
  let copied = false;
  const say = (name: string, teams: Team[]): void => {
    const useless = teams !== base && hashGames(teams) === hash;
    const some = teams.some((team) => team.copied);
    const note = some ? 'no cambia ninguna de las partidas que se juegan' : 'ninguna partida cambia';
    console.log(table.row(useless ? `${name} (${note})` : name, teams));
    if (!useless) for (const twin of twinNotes(teams)) console.log(`  AVISO: ${twin}`);
    copied ||= some;
    for (const team of teams)
      for (const metric of METRIC_NAMES) {
        const { mean, low, high } = measureTeam(team, metric);
        figures.push(
          [
            name,
            team.strategy,
            team.players,
            metric,
            ...[mean, low, high].map((n) => +n.toFixed(3)),
            team.copied ? 'sí' : '',
          ].join('\t'),
        );
      }
    writeFileSync(FIGURES, `${figures.join('\n')}\n`);
  };
  console.log(table.header());
  say('los de ahora', base);
  for (const { name, shared } of copies) {
    const teams = await player.again({ ...options, shared }).catch((cause: unknown) => {
      throw new Error(`con ${name} no se puede jugar: ${String(cause)}`, { cause });
    });
    say(name, teams);
  }
  console.log(
    `▲ gana más que adaptativa (soloTaller, más que ${rivalOf('soloTaller')}) · * cambia más de lo que explica el azar · las demás cifras, en ${FIGURES}`,
  );
  if (copied)
    console.log(
      `= copiada de los números de ahora, sin ▲ ni *: en ${SAMPLE} partidas de cada tamaño de equipo no cambia nada. Con --exacto se juegan todas`,
    );
}

async function run(options: Options): Promise<boolean> {
  const { player, ...settings } = options;
  if (options.variants.length > 0) {
    await tryVariants(options);
    player.end?.();
    return true;
  }
  // What they say is of the journeys that people make.
  const bands =
    options.route === ROUTE && options.granary + options.lookout + options.workshop === 0
      ? BANDS[options.difficulty]
      : {};
  const before = options.against === undefined ? null : await playBefore(options.against, options);
  const teams = await player.play(settings);
  if (teams.length === 0) throw new Error('ninguna de esas estrategias se juega con ese número de jugadores');
  if (player.end) {
    player.end();
    return true;
  }
  if (before) console.log(`${movesReport(before, teams)}\n`);
  else if (teams.some(({ strategy }) => !Object.hasOwn(bands, strategy))) {
    console.log(
      `${winsTable(teams)}\n▲ gana más que adaptativa, ▼ gana menos: solo cuando el azar no lo explica. A soloTaller se le compara con ${rivalOf('soloTaller')}\n`,
    );
    console.log(
      `${stretchesTable(teams)}\nde las que empiezan cada etapa, las que la superan (vida de la bestia al empezarla)\n`,
    );
    console.log(`${usageTable(teams)}\n`);
  }

  if (!Object.hasOwn(bands, teams[0].strategy) || options.route !== ROUTE) console.log(`${biomesTable(teams)}\n`);
  for (const note of twinNotes(teams)) console.log(`AVISO: ${note}`);
  const rows = ofStretches(judge(teams, bands), options.stretches);
  if (rows.length > 0) console.log(`${bandsTable(rows)}\nbandas: ${BANDS_ORIGIN}\n`);
  const problems = rows
    .filter((r) => !r.ok)
    .map((r) => `${r.strategy} · ${people(r.players)} · ${r.metric} ${show(r)} fuera de la banda ${r.band!.join('-')}`);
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
  options = await read();
} catch (error) {
  fail(error, `\n\n${USAGE}`);
}
process.exitCode = (await run(options).catch(fail)) ? 0 : 1;
