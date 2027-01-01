// `pnpm medir`: performance, leaks, download and network, each one with its budget. Fails when one is over it.
import { parseArgs } from 'node:util';
import { SCENARIOS, type ScenarioName } from '../packages/shared/src/scenarios.ts';
import { measureBiomes } from './medir/biomes.ts';
import type { Verdict } from './medir/budgets.ts';
import type { Garbage } from './medir/garbage.ts';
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
     pnpm medir <escenario> lo que cuesta dibujar ese, y qué funciones dejan la basura
     pnpm medir biomas      lo que cuesta dibujar cada bioma, y pasar de uno a otro
     pnpm medir red         compara reglas para la cola de órdenes (scripts/medir/rules.ts) con la del juego
Sin escenario, la carga es estres: mírala con pnpm ver estres.
escenarios: ${Object.keys(SCENARIOS).join(', ')}
--ci es lo que ejecuta verify: no juzga el tiempo de imagen, porque el servidor de CI dibuja por software, y a la CPU
solo le pide que no sea un desastre.`;

const short = (n: number): string => (Number.isInteger(n) || n >= 100 ? String(Math.round(n)) : n.toFixed(1));

function line({ ok, label, value, unit, limit, note }: Verdict): string {
  const amount = `${short(value)}${limit === null ? '' : ` / ${limit}`} ${unit}`.trimEnd();
  const mark = ok ? (limit === null ? '-    ' : 'ok   ') : 'FALLO';
  return `${mark} ${label.padEnd(42)} ${amount.padEnd(16)} ${note ?? ''}`.trimEnd();
}

const ROWS = 12;

/** A function counts what the browser and the engine did for it, but not what the other functions it called did. */
function table({ rate, shares }: Garbage): string {
  const row = (part: number, name: string, file = ''): string =>
    `  ${part.toFixed(2)} ${`${Math.round((100 * part) / rate)}%`.padStart(4)}  ${name.padEnd(28)} ${file}`.trimEnd();
  const rest = shares.slice(ROWS);
  const owners = new Map<string, number>();
  for (const share of shares) {
    const [owner] = share.file.split('/');
    owners.set(owner, (owners.get(owner) ?? 0) + share.rate);
  }
  const total = [...owners].map(([owner, part]) => `${owner} ${part.toFixed(2)}`).join(' · ');
  return [
    `reparto de la basura, en MB/s: ${total}`,
    ...shares.slice(0, ROWS).map((share) => row(share.rate, share.name, share.file)),
    ...(rest.length === 0
      ? []
      : [
          row(
            rest.reduce((sum, share) => sum + share.rate, 0),
            `otras ${rest.length}`,
          ),
        ]),
  ].join('\n');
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
  red = false,
  biomes = false,
  scenario: ScenarioName | null = null;
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { ci: { type: 'boolean' } } });
  ci = values.ci ?? false;
  red = positionals[0] === 'red';
  biomes = positionals[0] === 'biomas';
  if (positionals.length > 1 || (positionals.length > 0 && ci)) throw new Error('argumentos de más');
  if (positionals.length > 0 && !red && !biomes) {
    const known = (Object.keys(SCENARIOS) as ScenarioName[]).find((name) => name === positionals[0]);
    if (!known) throw new Error(`"${positionals[0]}" no es un escenario`);
    scenario = known;
  }
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exit(1);
}

if (red) compareRules();
else if (biomes) {
  try {
    const { renderer, stages } = await measureBiomes();
    for (const { name, verdicts } of stages) {
      console.log(name);
      for (const verdict of verdicts) console.log(`  ${line(verdict)}`);
    }
    const ok = stages.every(({ verdicts }) => verdicts.every((v) => v.ok));
    console.log(`${ok ? 'ok ' : 'FALLO '}(${renderer})`);
    process.exitCode = ok ? 0 : 1;
  } catch (error) {
    console.log(`FALLO ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
} else {
  const start = performance.now();
  try {
    const { renderer, software, verdicts, garbage } = await medir(ci, {}, scenario);
    for (const verdict of verdicts) console.log(line(verdict));
    if (scenario) console.log(table(garbage));
    const failed = verdicts.filter((v) => !v.ok).length;
    // It is the one that a change comes near without noticing: `verify` shows it although it passes.
    const left = verdicts
      .filter(({ label }) => label.endsWith('basura'))
      .map(({ label, value, limit, unit }) => `${label} ${short(value)} / ${limit} ${unit} · `);
    console.log(
      `${failed === 0 ? 'ok ' : ''}${verdicts.length - failed} de ${verdicts.length} en presupuesto · ${left.join('')}` +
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
