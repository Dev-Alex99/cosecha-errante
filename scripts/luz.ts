// `pnpm luz`: whether the enemies and the warnings can be told from the floor, also by someone colour blind, and whether
// the night flickers or gets lost. Fails when something is over its limit (scripts/luz/limits.ts).
import { SIGHT_NAMES } from './luz/color.ts';
import { EXPLAIN, judge } from './luz/limits.ts';
import { PARTS, luz } from './luz/run.ts';

const LABEL = 46,
  CELL = 20;
try {
  const start = performance.now();
  const { renderer, ...results } = await luz(PARTS);
  const verdicts = judge(results);
  console.log(EXPLAIN);
  console.log(' '.repeat(LABEL + 6) + SIGHT_NAMES.map((name) => name.padEnd(CELL)).join(''));
  for (const { ok, label, values } of verdicts)
    console.log(
      `${ok === null ? '-    ' : ok ? 'ok   ' : 'FALLO'} ${label.padEnd(LABEL)}${values.map((v) => v.padEnd(CELL)).join('')}`.trimEnd(),
    );
  const judged = verdicts.filter((v) => v.ok !== null).length;
  const failed = verdicts.filter((v) => v.ok === false).length;
  console.log(
    `${failed === 0 ? 'ok ' : ''}${judged - failed} de ${judged} dentro del límite · ${renderer} · ` +
      `${((performance.now() - start) / 1000).toFixed(1)} s`,
  );
  process.exitCode = failed === 0 ? 0 : 1;
} catch (error) {
  console.log(`FALLO ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
// Vite and the browser may keep handles open.
process.exit();
