// `pnpm ritmo`: what it costs to simulate the game, however busy the machine is. It warns, and never fails.
import { parseArgs } from 'node:util';
import { SHARED } from './equilibrio/run.ts';
import { costNotices, measureCost, type Cost } from './ritmo/cost.ts';
import { extract, findCommit } from './repetir/versions.ts';

const USAGE = `uso: pnpm ritmo [--contra <commit>]
Cuánto procesador gasta un tick, comparado con un trabajo fijo, y cuántas veces hay que recompilar una misma función.
Avisa si alguno pasa de su límite (scripts/ritmo/cost.ts). verify también lo ejecuta.
--contra mide además las reglas de ese commit: así sabes si lo encareció tu cambio.`;

const show = ({ tick, again }: Cost): string =>
  `coste ${tick.toFixed(1)} por tick · ${again.name} se recompila ${again.times} veces`;

try {
  const { values } = parseArgs({ options: { contra: { type: 'string' } } });
  if (values.contra !== undefined)
    console.log(`${show(await measureCost(extract(findCommit(values.contra))))} · ${values.contra}`);
  const cost = await measureCost(SHARED);
  const notices = costNotices(cost);
  console.log(`${notices.length === 0 ? 'ok ' : ''}${show(cost)}`);
  for (const notice of notices) console.log(notice);
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exitCode = 1;
}
