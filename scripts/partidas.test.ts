import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PARTS } from './equilibrio/parts.ts';
import { readOrder } from './share/order.ts';

const orders = (text: string): string[] => readOrder(text, ['equilibrio', 'objetivos']);
const ROOT = resolve(import.meta.dirname, '..');
const LAB = join(ROOT, '.verify/partidas-test');
beforeAll(() => {
  rmSync(LAB, { recursive: true, force: true });
  mkdirSync(LAB, { recursive: true });
});
afterAll(() => rmSync(LAB, { recursive: true, force: true }));

interface Said {
  status: number;
  stdout: string;
  stderr: string;
}
async function run(cwd: string, script: string, args: readonly string[], env = {}): Promise<Said> {
  const child = spawn(process.execPath, [join(ROOT, 'scripts', script), ...args], {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const said = { stdout: '', stderr: '' };
  child.stdout.on('data', (data) => (said.stdout += String(data)));
  child.stderr.on('data', (data) => (said.stderr += String(data)));
  const [status] = (await once(child, 'close')) as [number];
  return { status, ...said };
}

/** An order on `of` machines, each one with its folder, and what comes of joining what they leave in `join`. */
async function share(name: string, orden: string, of: number): Promise<{ parts: Said[]; folder: string }> {
  const folder = join(LAB, name, 'partes');
  const parts = await Promise.all(
    Array.from({ length: of }, async (_, i) => {
      const machine = join(LAB, name, String(i));
      mkdirSync(machine, { recursive: true });
      const said = await run(machine, 'partidas.ts', ['--parte', `${i + 1}/${of}`], { ORDEN: orden });
      cpSync(join(machine, PARTS), folder, { recursive: true });
      return said;
    }),
  );
  return { parts, folder };
}
const joined = (folder: string, orden: string): Promise<Said> =>
  run(join(folder, '..'), 'partidas.ts', ['--juntar', folder], { ORDEN: orden });

/** What is left for whoever wants all the figures of each set of numbers, if there is any. */
const figures = (machine: string): string[] =>
  globSync('.verify/variantes.tsv', { cwd: machine }).map((file) => readFileSync(join(machine, file), 'utf8'));

// One after another: each one already starts as many processes as cores there are in CI, where another file is compiling.
describe('the games that several machines play', { timeout: 60_000 }, () => {
  const few = '--partidas 5 --procesos 1 --jugadores 1,2 --estrategias sinGranja,temeraria';

  // Several rounds of games: with one team of each it is already seen whether each part plays its own in all of them.
  const fewer = few.replace('1,2', '1');

  it.each([
    ['tables', 3, `equilibrio ${few} --dificultad alta --bioma volcan --granero 3 --mirador 1`],
    [
      'bands',
      3,
      'equilibrio --partidas 5 --procesos 1 --jugadores 1 --estrategias medio --etapas 1 --hash 0123456789ab',
    ],
    ['before', 2, `equilibrio ${fewer} --contra HEAD`],
    // The line of each set of numbers, also of the one that changes nothing.
    [
      'numbers',
      2,
      `equilibrio ${fewer} --variante "BEAST.hp=60|240; PLAYER.reviveRange=25" --cifras victorias,segundos`,
    ],
  ])('are told as if one had played them all: %s', async (name, of, orden) => {
    const here = join(LAB, name, 'here');
    mkdirSync(here, { recursive: true });
    const [command, ...args] = orders(orden);
    const [{ parts, folder }, alone] = await Promise.all([share(name, orden, of), run(here, `${command}.ts`, args)]);
    expect(parts.map(({ status, stderr }) => [status, stderr])).toEqual(parts.map(() => [0, '']));
    // A part of the games says nothing of who wins.
    for (const { stdout } of parts) expect(stdout).not.toMatch(/±|victorias|hash/);
    expect(alone.stdout).toMatch(/\d/);
    expect(await joined(folder, orden)).toEqual(alone);
    expect(figures(join(folder, '..'))).toEqual(figures(here));
  });

  it('are all there or there is no table, and it says what is missing', async () => {
    const orden = `equilibrio ${few}`;
    const { folder } = await share('missing', orden, 4);
    const [, second, third] = readdirSync(folder).toSorted();
    const file = join(folder, third, '0.bin'),
      before = readFileSync(file);
    // The games of another part in place of its own: as many files as there should be, and not all the games.
    writeFileSync(file, readFileSync(join(folder, second, '0.bin')));
    expect(await joined(folder, orden)).toEqual({
      status: 1,
      stdout: '',
      stderr: 'error: han llegado 15 partidas de 20: así no hay tabla\n',
    });
    writeFileSync(file, before);
    const other = await joined(folder, orden.replace('--partidas 5', '--partidas 6'));
    expect(other).toMatchObject({ status: 1, stdout: '' });
    expect(other.stderr).toContain('jugó con otras reglas u otras opciones');
    // One that did not get to its end leaves its games, but not what says that they are all of them.
    rmSync(join(folder, third, 'parte.json'));
    rmSync(join(folder, second), { recursive: true });
    const { status, stdout, stderr } = await joined(folder, orden);
    expect([status, stdout]).toEqual([1, '']);
    expect(stderr).toContain('de las 4 partes faltan: 2, 3. Sin ellas no hay tabla');
    const none = await joined(join(LAB, 'missing/none'), orden);
    expect(none).toMatchObject({ status: 1, stdout: '', stderr: expect.stringContaining('no ha llegado ninguna') });
  });

  it.each([
    [['--parte', '9/8'], '"9/8" no vale'],
    [['--parte', '1'], '"1" no vale'],
    [['--parte', '1/2', '--juntar', 'partes'], '--parte no vale con --juntar'],
  ])('are not shared out with %j', async (args, message) => {
    const { status, stderr } = await run(LAB, 'objetivos.ts', args);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
  });
});

describe('the order that somebody writes in a field', () => {
  it('is cut in words as a shell would, and nothing in it is anything else', () => {
    expect(orders(' objetivos ')).toEqual(['objetivos']);
    expect(orders(`equilibrio --variante "NIGHT.perDay=15|19; corn.food=5" --cifras='victorias,hambre'`)).toEqual([
      'equilibrio',
      '--variante',
      'NIGHT.perDay=15|19; corn.food=5',
      '--cifras=victorias,hambre',
    ]);
    expect(orders('equilibrio $(id) `id` ; id && id > x')).toEqual([
      'equilibrio',
      '$(id)',
      '`id`',
      ';',
      'id',
      '&&',
      'id',
      '>',
      'x',
    ]);
  });

  it.each([
    ['', '"" no vale'],
    ['romper', '"romper" no vale; la orden empieza por equilibrio o objetivos'],
    ['../romper', '"../romper" no vale'],
    ['pnpm equilibrio', 'sin pnpm'],
    ['equilibrio --variante "BARN=1', 'comillas sin cerrar'],
    ['equilibrio --parte 1/2', '--parte lo pone el flujo'],
    ['objetivos --juntar=x', '--juntar=x lo pone el flujo'],
  ])('is refused: %s', (text, message) => {
    expect(() => orders(text)).toThrow(message);
  });

  it('never gets into a command of any workflow, only into what the command reads', () => {
    for (const file of globSync('.github/workflows/*.yml', { cwd: ROOT })) {
      const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
      const places = lines.filter((line) => /\$\{\{[^}]*(inputs|github\.event)\b/.test(line));
      expect(places.filter((line) => !/^\s*(run-name|ref|[A-Z]+): /.test(line))).toEqual([]);
    }
  });
});

describe.each(['partidas', 'comparar'])('the workflow %s', (name) => {
  const FLOW = readFileSync(join(ROOT, `.github/workflows/${name}.yml`), 'utf8');

  it('starts as many machines as parts there are, and at most eight', () => {
    const [, list] = /part: \[([\d, ]+)\]/.exec(FLOW)!;
    const parts = list.split(', ').map(Number);
    expect(parts).toEqual(Array.from({ length: parts.length }, (_, i) => i + 1));
    expect(parts.length).toBeLessThanOrEqual(8);
    expect(FLOW).toContain(`--parte \${{ matrix.part }}/${parts.length}\n`);
  });

  it('only reads, waits in line and runs on free machines', () => {
    expect(FLOW).toMatch(/^permissions:\n {2}contents: read\n\n/m);
    expect(FLOW.match(/permissions:/g)).toHaveLength(1);
    expect(FLOW).toContain(`\nconcurrency:\n  group: ${name}\n  queue: max\n`);
    expect(new Set(FLOW.match(/runs-on: .*/g))).toEqual(new Set(['runs-on: ubuntu-latest']));
  });
});
