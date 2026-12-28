// `pnpm sonidos`: which things that happen in the game have no sound yet, and what those that have one are like.
import { parseArgs } from 'node:util';
import { RECIPES } from '../packages/client/src/sound/synth.ts';
import { checkSounds } from './sonidos/checks.ts';
import { measureWarnings } from './sonidos/fights.ts';
import { SoundLab } from './sonidos/lab.ts';
import { addLoop, listSet, problemsOf, readManifest } from './sonidos/manifest.ts';
import { table } from './sonidos/table.ts';

const USAGE = `uso: pnpm sonidos                                        qué suena con cada cosa que pasa, y qué falta
     pnpm sonidos medir [--navegador chrome|firefox]     mide cada sonido y la mezcla; falla si algo se sale
     pnpm sonidos avisos                                 juega nueve peleas y falla si no destaca un aviso contra ti
     pnpm sonidos partir <bucle.webm> <bucle.m4a> --desde 0.1 --hasta 48.1
                                                         lo corta sin recodificarlo y lo deja en el set; usa ffmpeg`;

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

async function listenToFights(): Promise<boolean> {
  const all = await measureWarnings();
  for (const { ok, fight, at, name, bands, over } of all)
    if (!ok)
      console.log(
        `FALLO ${name} a los ${at.toFixed(1)} s de ${fight}: destaca en ${bands} tercios de octava, ${over.toFixed(1)} dB sobre lo demás`,
      );
  const good = all.filter(({ ok }) => ok).length;
  console.log(`destacan ${good} de ${all.length} avisos contra quien escucha`);
  return all.length > 0 && good === all.length;
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      navegador: { type: 'string', default: 'chrome' },
      desde: { type: 'string', default: '' },
      hasta: { type: 'string', default: '' },
    },
  });
  const [what, ...more] = positionals;
  if (what === 'partir') {
    const [from, to] = [Number.parseFloat(values.desde), Number.parseFloat(values.hasta)];
    if (more.length === 0 || !(from >= 0 && to > from)) throw new Error('faltan los archivos, --desde o --hasta');
    for (const file of more) console.log(addLoop(file, from, to));
  } else {
    if (more.length > 0 || (what && what !== 'medir' && what !== 'avisos'))
      throw new Error(`"${positionals.join(' ')}" no vale`);
    const ok = what === 'avisos' ? await listenToFights() : what ? await measure(values.navegador) : list();
    process.exitCode = ok ? 0 : 1;
  }
} catch (error) {
  console.error(`error: ${error instanceof Error ? error.message : String(error)}\n\n${USAGE}`);
  process.exitCode = 1;
}
// The browser may keep handles open.
process.exit();
