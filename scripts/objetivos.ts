// `pnpm objetivos`: whether the whole journey is as it should be. It asks for the turn of the machine for each go.
import { parseArgs } from 'node:util';
import { BIOMES, Difficulty } from '../packages/shared/src/index.ts';
import { playInTurns } from './equilibrio/batches.ts';
import { bandsTable, gapsTable, placesTable, stretchesTable } from './equilibrio/report.ts';
import { APART, check, playTargets } from './equilibrio/targets.ts';

const USAGE = `uso: pnpm objetivos [--partidas 200] [--semilla 0]
Todo lo que debe cumplir el viaje (scripts/equilibrio/targets.ts): lo que gana cada bot en las dos dificultades, que no
dependa del orden de los biomas y que irse no compense. Enseña además cada bioma de principio a fin, que nadie juega así.
Falla si algo no se cumple. Con 200 partidas tarda alrededor de un cuarto de hora, en tandas de unos dos minutos que
sueltan el turno entre una y otra.`;
const DIFFICULTIES = { normal: Difficulty.Normal, alta: Difficulty.Hard };

async function measure(games: number, seed: number): Promise<boolean> {
  const { journeys, biomes } = await playTargets({ games, workers: 3, seed }, playInTurns);
  const { rows, orders, alone, problems } = check(journeys, biomes, seed);
  const names = [...biomes.keys()].map((biome) => BIOMES[biome].name);
  for (const [name, difficulty] of Object.entries(DIFFICULTIES)) {
    const teams = journeys.get(difficulty)!;
    const compared = teams.filter(({ strategy }) => orders.get(difficulty)!.some((gap) => gap.strategy === strategy));
    console.log(`dificultad ${name}\n\n${bandsTable(rows.get(difficulty)!)}\n\n${stretchesTable(teams)}\n`);
    console.log(`${placesTable(compared)}\n`);
    console.log(
      `${gapsTable(
        names.slice(1).map((biome) => `${biome} antes`),
        orders.get(difficulty)!,
        APART,
      )}\n`,
    );
  }
  console.log(`diagnóstico: cada bioma de principio a fin, en la alta\n\n${gapsTable(names, alone)}\n`);
  for (const problem of problems) console.log(`FALLO ${problem}`);
  console.log(`${problems.length === 0 ? 'ok ' : ''}${games} partidas por equipo · media ±margen del 95%`);
  return problems.length === 0;
}

try {
  const { values } = parseArgs({
    options: { partidas: { type: 'string', default: '200' }, semilla: { type: 'string', default: '0' } },
  });
  const [games, seed] = [Number(values.partidas), Number(values.semilla)];
  if (!(Number.isInteger(games) && games >= 5 && games <= 2000)) throw new Error('--partidas: de 5 a 2000');
  if (!(Number.isInteger(seed) && seed >= 0 && seed <= 1000)) throw new Error('--semilla: de 0 a 1000');
  if (!(await measure(games, seed))) process.exitCode = 1;
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exitCode = 1;
}
