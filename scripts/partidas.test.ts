import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, globSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PARTS, PLAN, SLOTS, shareOut } from './equilibrio/parts.ts';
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
    ['tables', 3, `equilibrio ${few} --dificultad alta --bioma volcan --granero 3 --mirador 1`, /superan/],
    [
      'bands',
      3,
      'equilibrio --partidas 5 --procesos 1 --jugadores 1 --estrategias medio --etapas 1 --hash 0123456789ab',
      /FALLO el hash/,
    ],
    ['before', 2, `equilibrio ${fewer} --contra HEAD`, /\d/],
    // The line of each set of numbers, also of the one that changes nothing.
    [
      'numbers',
      2,
      `equilibrio ${fewer} --variante "BEAST.hp=60|240; PLAYER.reviveRange=25" --cifras victorias,segundos`,
      /BEAST\.hp=240; .*\(ninguna partida cambia\)/,
    ],
    // Nobody revives anybody alone: each part plays its sample and leaves the rest. With the other one, all of them.
    [
      'copies',
      2,
      'equilibrio --partidas 42 --procesos 1 --jugadores 1 --etapas 1 --estrategias sinGranja --variante "PLAYER.reviveRange=25" --variante "BEAST.hp=60"',
      /^\d+= .*reviveRange=25 \(no cambia ninguna de las partidas que se juegan\)\n(.*\n)*\d+\*? .*BEAST\.hp=60\n/m,
    ],
  ])('are told as if one had played them all: %s', async (name, of, orden, says) => {
    const here = join(LAB, name, 'here');
    mkdirSync(here, { recursive: true });
    const [command, ...args] = orders(orden);
    const [{ parts, folder }, alone] = await Promise.all([share(name, orden, of), run(here, `${command}.ts`, args)]);
    expect(parts.map(({ status, stderr }) => [status, stderr])).toEqual(parts.map(() => [0, '']));
    // A part of the games says nothing of who wins.
    for (const { stdout } of parts) expect(stdout).not.toMatch(/±|victorias|hash/);
    expect(alone.stdout).toMatch(says);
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
    [['--parte', '1/2', '--juntar', 'partes'], '--parte, --juntar y --repartir no valen juntos'],
    [['--parte', '1/2', '--repartir', '1'], '--parte, --juntar y --repartir no valen juntos'],
    [['--repartir', 'x'], '"x" no vale'],
  ])('are not shared out with %j', async (args, message) => {
    const { status, stderr } = await run(LAB, 'objetivos.ts', args);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
  });
});

describe('how an order is shared out', () => {
  const partsOf = (seconds: number): number => shareOut(seconds, 0).length;

  it('is in parts of ten minutes, and never in more than an order can number', () => {
    expect([0, 1, 600, 601, 6000].map(partsOf)).toEqual([1, 1, 1, 2, 10]);
    expect(partsOf(1e9)).toBe(99);
    expect(shareOut(1300, 0).map(({ part, of }) => `${part}/${of}`)).toEqual(['1/3', '2/3', '3/3']);
  });

  it('goes through all the lines, one after another, from the one it is told', () => {
    const slots = (first: number): number[] => shareOut(600 * (SLOTS + 1), first).map(({ slot }) => slot);
    expect(slots(0)).toEqual([1, 2, 3, 4, 5, 6, 7, 1]);
    expect(slots(SLOTS + 5)).toEqual([6, 7, 1, 2, 3, 4, 5, 6]);
  });

  it('counts every game of every round, and plays none', { timeout: 60_000 }, async () => {
    const machine = join(LAB, 'plan');
    mkdirSync(machine, { recursive: true });
    const plan = async (orden: string, n: number): Promise<unknown> => {
      const said = await run(machine, 'partidas.ts', ['--repartir', String(n)], { ORDEN: orden });
      expect(said).toEqual({ status: 0, stdout: '', stderr: '' });
      return JSON.parse(readFileSync(join(machine, PLAN), 'utf8'));
    };
    const one = 'equilibrio --partidas 2000 --jugadores 4 --estrategias adaptativa';
    // 800 seconds, and three times as many with two more sets of numbers.
    expect(await plan(one, 2)).toEqual({ include: shareOut(800, 6) });
    expect(await plan(`${one} --variante "BEAST.hp=60|240"`, 3)).toEqual({ include: shareOut(2400, 9) });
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
    ['objetivos --repartir 1', '--repartir lo pone el flujo'],
  ])('is refused: %s', (text, message) => {
    expect(() => orders(text)).toThrow(message);
  });

  it('never gets into a command of any workflow, only into what the command reads', () => {
    for (const file of globSync('.github/workflows/*.yml', { cwd: ROOT })) {
      const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
      const places = lines.filter((line) => /\$\{\{[^}]*(inputs|github\.event)\b/.test(line));
      expect(places.filter((line) => !/^\s*(run-name|ref|group|[A-Z]+): /.test(line))).toEqual([]);
    }
  });
});

const flow = (name: string): string => readFileSync(join(ROOT, `.github/workflows/${name}.yml`), 'utf8');

describe.each(['partidas', 'comparar'])('the workflow %s', (name) => {
  it('only reads and runs on free machines', () => {
    expect(flow(name)).toMatch(/^permissions:\n {2}contents: read\n\n/m);
    expect(flow(name).match(/permissions:/g)).toHaveLength(1);
    expect(new Set(flow(name).match(/runs-on: .*/g))).toEqual(new Set(['runs-on: ubuntu-latest']));
  });
});

describe('the machines at once', () => {
  it('are as many as parts there are in romper', () => {
    const text = flow('romper');
    const [, list] = /part: \[([\d, ]+)\]/.exec(text)!;
    const parts = list.split(', ').map(Number);
    expect(parts).toEqual([1, 2, 3, 4, 5, 6]);
    expect(text).toContain(`name: parte \${{ matrix.part }} de ${parts.length}\n`);
    expect(text).toContain(`--parte \${{ matrix.part }}/${parts.length}`);
    expect(text).toContain('\nconcurrency:\n  group: comparar-romper\n  queue: max\n');
  });

  it('are six in comparar, in the line of romper, and only one for repetir, in its own', () => {
    const text = flow('comparar');
    const group = "${{ startsWith(inputs.orden, 'repetir') && 'comparar-repetir' || 'comparar-romper' }}";
    expect(text).toContain(`\nconcurrency:\n  group: ${group}\n  queue: max\n`);
    expect(text).toContain('part: ${{ fromJSON(needs.pin.outputs.parts) }}\n');
    expect(text).toContain('--parte ${{ matrix.part }}/${{ needs.pin.outputs.of }}\n');
    const [count] = / +of=6\n(?: +.*\n)*? +echo "parts=.*\n/.exec(text)!;
    const share = (ORDEN: string): string => {
      const file = join(LAB, `${ORDEN.slice(0, 3)}.txt`);
      execFileSync('bash', ['-c', count], { env: { ...process.env, ORDEN, GITHUB_OUTPUT: file } });
      return readFileSync(file, 'utf8');
    };
    expect(share('repetir --contra origin/main')).toBe('of=1\nparts=[1]\n');
    expect(share('ver todos --contra origin/main')).toBe('of=6\nparts=[1,2,3,4,5,6]\n');
  });

  it('are one for each line in partidas, whatever the orders there are', () => {
    const text = flow('partidas');
    expect(text).toContain(`\n      max-parallel: ${SLOTS}\n`);
    expect(text).toContain('\n    concurrency:\n      group: partidas-${{ matrix.slot }}\n      queue: max\n');
    // Not even the whole order waits for another one.
    expect(text.match(/concurrency:/g)).toHaveLength(1);
    expect(text).toContain('--parte ${{ matrix.part }}/${{ matrix.of }}\n');
  });
});
