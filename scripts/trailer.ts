// `pnpm trailer`: plays again the shots of the trailer in a real browser, without waiting for real time, and joins them.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { join, resolve } from 'node:path';
import { messageOf } from './arte/pictures.ts';
import { LONG, NAMES, inGoes, shotNamed } from './trailer/shots.ts';

const ROOT = resolve(import.meta.dirname, '..');
const DIR = join(ROOT, '.verify/trailer-planos'),
  DIST = join(DIR, 'cliente');
const USAGE = `uso: pnpm trailer [todo|unir|<plano>...] [--sonido]
  todo       graba los ${NAMES.length} planos y los une: ${LONG} s, en unos cinco minutos
  <plano>    graba solo esos, para después unirlos: ${NAMES.join(', ')}
  unir       une los que ya están grabados, sin volver a jugarlos
  --sonido   solo lo que se oye, que tarda mucho menos
Deja los vídeos en .verify/trailer-planos/. Necesita ffmpeg. No se suben al repositorio.`;

/** Each go asks for the turn of the machine and gives it back, so that whoever waits does not wait for all of them. */
async function go(...args: string[]): Promise<void> {
  const files = [join(ROOT, 'scripts/turn.sh'), process.execPath, join(ROOT, 'scripts/trailer/go.ts')];
  const child = spawn('sh', [...files, ...args], { stdio: 'inherit' });
  const [status] = (await once(child, 'exit')) as [number | null];
  if (status !== 0) throw new Error(`no ha terminado: ${args[0]} ${args[3] ?? ''}`);
}

const args = process.argv.slice(2),
  onlySound = args.includes('--sonido'),
  asked = args.filter((arg) => arg !== '--sonido');
if (args.length === 0) {
  console.log(USAGE);
  process.exit(0);
}
try {
  const isAll = asked.length === 0 || asked[0] === 'todo',
    joins = isAll || asked[0] === 'unir';
  const names = isAll ? NAMES : joins ? [] : asked.map(shotNamed);
  for (const some of inGoes(names, onlySound))
    await go('planos', DIST, DIR, some.join(','), onlySound ? 'sonido' : 'todo');
  if (joins) {
    await go('sonido', DIST, DIR);
    if (!onlySound) await go('unir', DIST, DIR);
  }
} catch (error) {
  console.error(`error: ${messageOf(error)}`);
  process.exit(1);
}
