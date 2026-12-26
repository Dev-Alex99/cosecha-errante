// `pnpm sonidos`: which things that happen in the game have no sound yet, and what those that have one are like.
import { parseArgs } from 'node:util';
import { RECIPES } from '../packages/client/src/sound/synth.ts';
import { checkSounds } from './sonidos/checks.ts';
import { SoundLab } from './sonidos/lab.ts';
import { listSet, problemsOf, readManifest } from './sonidos/manifest.ts';
import { table } from './sonidos/table.ts';

const USAGE = `uso: pnpm sonidos                                        qué suena con cada cosa que pasa, y qué falta
     pnpm sonidos medir [--navegador chrome|firefox]     mide cada sonido y la mezcla; falla si algo se sale`;

function list(): boolean {
  const recorded = readManifest();
  const sounds = recorded?.sounds ?? {};
  const { rows, mute, unused } = table(new Set([...Object.keys(RECIPES), ...Object.keys(sounds)]));
  for (const row of rows) {
    const { who, what, cue } = row;
    const state = mute.includes(row) ? 'FALTA' : cue === 'silent' ? '-' : cue in sounds ? 'grabado' : 'generado';
    console.log(
      `${state.padEnd(9)} ${who.padEnd(20)} ${what.padEnd(12)} ${cue === 'silent' ? 'calla a propósito' : cue}`,
    );
  }
  if (unused.length > 0) console.log(`\nNadie pide: ${unused.join(', ')}`);
  console.log(`\nfaltan ${mute.length} de ${rows.length}`);
  const problems = recorded ? problemsOf(recorded, listSet()) : [];
  for (const problem of problems) console.log(`FALLO ${problem}`);
  return problems.length === 0;
}

async function measure(browser: string): Promise<boolean> {
  if (browser !== 'chrome' && browser !== 'firefox') throw new Error(`--navegador: "${browser}" no vale`);
  const lab = new SoundLab();
  try {
    await lab.open(browser);
    const checks = await checkSounds(lab);
    for (const { ok, text } of checks) console.log(`${ok ? 'ok   ' : 'FALLO'} ${text}`);
    return checks.every(({ ok }) => ok);
  } finally {
    await lab.close();
  }
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { navegador: { type: 'string', default: 'chrome' } },
  });
  const [what, ...more] = positionals;
  if (more.length > 0 || (what && what !== 'medir')) throw new Error(`"${positionals.join(' ')}" no vale`);
  process.exitCode = (what ? await measure(values.navegador) : list()) ? 0 : 1;
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exitCode = 1;
}
// The browser may keep handles open.
process.exit();
