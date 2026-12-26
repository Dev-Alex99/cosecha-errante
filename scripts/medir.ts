// `pnpm medir`: performance, leaks, download and network, each one with its budget. Fails when one is over it.
import { parseArgs } from 'node:util';
import type { Verdict } from './medir/budgets.ts';
import {
  NETWORKS,
  measureCheat,
  measureDrift,
  measureNetwork,
  measureRecovery,
  type NetworkName,
} from './medir/net.ts';
import { GAME_RULE, RULES, type QueueRule } from './medir/rules.ts';
import { medir } from './medir/run.ts';

const USAGE = `uso: pnpm medir [--ci]      mide el juego y falla si algo pasa de su presupuesto (scripts/medir/budgets.ts)
     pnpm medir red         compara reglas para la cola de órdenes (scripts/medir/rules.ts) con la del juego
La carga es el escenario estres: mírala con pnpm ver estres.
--ci es lo que ejecuta verify: no juzga el tiempo de imagen, porque el servidor de CI dibuja por software, y a la CPU
solo le pide que no sea un desastre.`;

const short = (n: number): string => (Number.isInteger(n) || n >= 100 ? String(Math.round(n)) : n.toFixed(1));

function line({ ok, label, value, unit, limit, note }: Verdict): string {
  const amount = `${short(value)}${limit === null ? '' : ` / ${limit}`} ${unit}`.trimEnd();
  const mark = ok ? (limit === null ? '-    ' : 'ok   ') : 'FALLO';
  return `${mark} ${label.padEnd(42)} ${amount.padEnd(16)} ${note ?? ''}`.trimEnd();
}

function compareRules(): void {
  const rules: [string, QueueRule | null][] = [[GAME_RULE, null], ...Object.entries(RULES)];
  const rows: [string, (rule: QueueRule | null) => string][] = [
    ...(Object.keys(NETWORKS) as NetworkName[]).map((name): (typeof rows)[number] => [
      name,
      (rule) => {
        const { delay, empty, uneven } = measureNetwork(name, rule, 10);
        return `${delay.toFixed(0)} / ${empty.toFixed(1)} / ${uneven.toFixed(1)}`;
      },
    ]),
    [
      'recuperación tras 300 ms de corte',
      (rule) => {
        const seconds = measureRecovery(rule);
        return seconds === Infinity ? 'nunca' : `${seconds.toFixed(1)} s`;
      },
    ],
    ['reloj 0,2% rápido, tras 3 min', (rule) => `${Math.abs(measureDrift(rule)).toFixed(0)} ms`],
    ['ventaja del tramposo', (rule) => `+${measureCheat(rule).toFixed(1)}%`],
  ];
  console.log('retraso en ms / % de ticks sin orden / % de envíos en los que los demás ven un tirón\n');
  const table = [['red', ...rules.map(([name]) => name)]];
  for (const [name, read] of rows) table.push([name, ...rules.map(([, rule]) => read(rule))]);
  for (const row of table)
    console.log(
      row
        .map((text, i) => text.padEnd(i === 0 ? 36 : 22))
        .join('')
        .trimEnd(),
    );
}

let ci = false,
  red = false;
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { ci: { type: 'boolean' } } });
  ci = values.ci ?? false;
  red = positionals[0] === 'red';
  if (positionals.length > (red ? 1 : 0) || (red && ci)) throw new Error('argumentos de más');
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exit(1);
}

if (red) compareRules();
else {
  const start = performance.now();
  try {
    const { renderer, software, verdicts } = await medir(ci);
    for (const verdict of verdicts) console.log(line(verdict));
    const failed = verdicts.filter((v) => !v.ok).length;
    console.log(
      `${failed === 0 ? 'ok ' : ''}${verdicts.length - failed} de ${verdicts.length} en presupuesto · ` +
        `webgl ${software ? 'por SOFTWARE' : 'real'} (${renderer}) · ` +
        `${((performance.now() - start) / 1000).toFixed(1)} s`,
    );
    process.exitCode = failed === 0 ? 0 : 1;
  } catch (error) {
    console.log(`FALLO ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
// Vite and the browser may keep handles open.
process.exit();
