// `pnpm equilibrio`: bots play whole games with fixed seeds. Fails when a result leaves its band, and prints a hash of
// everything that happened, which stays the same as long as the game does.
import { parseArgs } from 'node:util';
import { BANDS, BANDS_ORIGIN, METRICS, type Metric } from './equilibrio/bands.ts';
import { hashAll, judge, playAll, type Row } from './equilibrio/run.ts';

const USAGE = `uso: pnpm equilibrio [--partidas 100] [--procesos 3] [--hash <uno anterior>]
Bots de habilidad media juegan esas partidas (de 5 a 2000) con 1, 2, 3 y 4 jugadores, siempre con las mismas semillas.
Falla si un resultado sale de su banda (scripts/equilibrio/bands.ts) más de lo que explica el azar: con más partidas
detecta cambios más pequeños.
--hash falla si alguna partida ya no es idéntica, bit a bit: para demostrar que reorganizar el código no cambió el
juego, copia el hash de antes y pásalo después con el mismo --partidas.`;

function read(): { games: number; workers: number; hash: string | undefined } {
  const { values } = parseArgs({
    options: {
      partidas: { type: 'string', default: '100' },
      procesos: { type: 'string', default: '3' },
      hash: { type: 'string' },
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
  return {
    games: whole(values.partidas, 5, 2000, '--partidas'),
    // The machine is shared: three at most.
    workers: whole(values.procesos, 1, 3, '--procesos'),
    hash: values.hash,
  };
}

const short = (n: number): string => String(n >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
const cell = (r: Row): string =>
  `${r.ok ? '' : '✗ '}${short(r.mean)} ±${short((r.high - r.low) / 2)}${r.band ? ` [${r.band.join('-')}]` : ''}`;

function table(rows: Row[]): string {
  const metrics = Object.keys(METRICS) as Metric[];
  const lines = [['jugadores', ...metrics.map((m) => (m === 'victorias' ? 'victorias %' : m))]];
  for (const players of new Set(rows.map((r) => r.players)))
    lines.push([String(players), ...rows.filter((r) => r.players === players).map(cell)]);
  const widths = lines[0].map((_, column) => Math.max(...lines.map((line) => line[column].length)));
  return lines.map((line) => line.map((text, i) => text.padEnd(widths[i])).join('  ')).join('\n');
}

let options: ReturnType<typeof read>;
try {
  options = read();
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exit(1);
}

const results = await playAll(options);
const rows = judge(results, BANDS);
const hash = hashAll(results);
const problems = rows
  .filter((r) => !r.ok)
  .map(
    (r) =>
      `${r.players} ${r.players === 1 ? 'jugador' : 'jugadores'} · ${r.metric} ${short(r.mean)} ` +
      `(entre ${short(r.low)} y ${short(r.high)}) fuera de la banda ${r.band!.join('-')}`,
  );
if (options.hash !== undefined && options.hash !== hash)
  problems.push(
    `el hash era ${options.hash} y ahora es ${hash}: cambiaron el juego, los bots, los escenarios o el número de partidas`,
  );

console.log(table(rows));
console.log(`media ±margen del 95% [banda] · bandas: ${BANDS_ORIGIN}`);
for (const problem of problems) console.log(`FALLO ${problem}`);
console.log(
  `${problems.length === 0 ? 'ok ' : ''}hash ${hash} · ${options.games} partidas por equipo · ` +
    `snapshot máximo ${Math.max(...results.flat().map((r) => r.maxBytes))} bytes`,
);
process.exit(problems.length === 0 ? 0 : 1);
