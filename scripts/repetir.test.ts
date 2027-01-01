import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { writeRecording } from '../packages/server/src/recordings.ts';
import type { Recording } from '../packages/shared/src/index.ts';
import { compare, play } from './repetir/compare.ts';
import { repetir, type Report } from './repetir/run.ts';
import { OUT, ROOT, isBehind, loadVersion, type Version } from './repetir/versions.ts';

const LAB = join(ROOT, '.verify/repetir-test');
const SHARED = join(ROOT, 'packages/shared');

let here: Version;
let recording: Recording;
beforeAll(async () => {
  rmSync(LAB, { recursive: true, force: true });
  mkdirSync(LAB, { recursive: true });
  here = await loadVersion(SHARED);
  // Short, and with enemies.
  recording = here.recordGame({ style: 'crowd', players: 3, seed: 2, restarted: false });
});
afterAll(() => rmSync(LAB, { recursive: true, force: true }));

/** One text of one file of the simulation, and what another version has in its place. */
type Change = [file: string, from: string, to: string];

function changed([file, from, to]: Change, dir = SHARED): string {
  const before = readFileSync(join(dir, file), 'utf8');
  if (!before.includes(from)) throw new Error(`${file} no longer contains "${from}": update this test`);
  return before.replace(from, to);
}

/** A copy of the simulation with some changes, as another version of the code. */
async function versionWith(name: string, ...changes: Change[]): Promise<Version> {
  const dir = join(LAB, name);
  cpSync(SHARED, dir, { recursive: true, filter: (path) => !/(node_modules|tsconfig\.json)$/.test(path) });
  for (const change of changes) writeFileSync(join(dir, change[0]), changed(change, dir));
  return loadVersion(dir);
}

/** The first line of the beast's turn, where a change shows up on its own. */
const beast = (line: string): Change => [
  'src/systems/beast.ts',
  'stepBeast(w: World): void {',
  `stepBeast(w: World): void {\n  ${line}`,
];

describe('comparing two versions of the code', () => {
  it('a copy that plays the same gives the same hash in every tick', async () => {
    const other = await versionWith('same', ['src/world.ts', 'private nextId = 1;', 'private nextId = 2 - 1;']);
    const { differences, onlyBase, onlyHere, ticks, hash, error } = compare(other, here, recording);
    expect([differences, onlyBase.size, onlyHere.size, error]).toEqual([[], 0, 0, null]);
    expect(ticks).toBeGreaterThan(1000);
    expect(hash).toBe(play(here, recording).hash);
  });

  it('names the first tick and the field where a rule changed, however little', async () => {
    const other = await versionWith('food', beast('if (w.tick === 435) w.food -= 1e-9;'));
    const { differences, tick } = compare(here, other, recording);
    expect(tick).toBe(435);
    expect(differences.map(({ field }) => field)).toEqual(['estado.food']);
    expect(Number(differences[0].base) - Number(differences[0].here)).toBeCloseTo(1e-9, 12);
  });

  it('names the enemy and the list when an enemy is missing or different', async () => {
    const slower = await versionWith('speed', ['src/content/enemies/awakened-corn.ts', 'speed: 40', 'speed: 39']);
    expect(compare(here, slower, recording).differences[0].field).toMatch(/^estado\.enemies\.\d+\.x$/);
    const fewer = await versionWith('none', ['src/world.ts', 'this.enemies.push(e);', '']);
    const { differences, onlyBase } = compare(here, fewer, recording);
    // The nests of the three players.
    expect(differences).toContainEqual({ field: 'estado.enemies.length', base: '3', here: '0' });
    expect(onlyBase.size).toBe(0);
  });

  it('a failure in only one version is a difference', async () => {
    const broken = await versionWith('broken', beast("if (w.tick === 99) throw new Error('broken content');"));
    const { differences, tick } = compare(here, broken, recording);
    expect(tick).toBe(99);
    expect(differences[0]).toEqual({ field: '(la partida)', base: 'sigue', here: 'lanza Error: broken content' });
    expect(compare(broken, broken, recording)).toMatchObject({ tick: 99, differences: [], error: /broken/ });
  });

  it('names what the client would read differently, even if the state is the same', async () => {
    const full = await versionWith('health', ['src/encode.ts', 'u8(Math.ceil((e.hp / e.maxHp) * 255));', 'u8(200);']);
    const { differences, tick } = compare(here, full, recording);
    expect(tick % recording.snapshotEvery).toBe(0);
    expect(differences.length).toBeGreaterThan(0);
    for (const { field } of differences) expect(field).toMatch(/^snapshot\.enemies\.\d+\.hp$/);
    const none = await versionWith('lost', [
      'src/snapshot.ts',
      'all.set(id, read(id));',
      'new Map().set(id, read(id));',
    ]);
    expect(compare(here, none, recording).differences[0]).toMatchObject({ base: 'está', here: 'no está' });
  });

  it('the bytes of the snapshot may change if the client reads the same', async () => {
    const other = await versionWith(
      'wire',
      ['src/encode.ts', '  list(w.events, (e) => {', '  u8(7);\n  list(w.events, (e) => {'],
      [
        'src/snapshot.ts',
        'for (let n = u8(); n > 0; n--) {\n    const type',
        'for (let n = 0 * u8() + u8(); n > 0; n--) {\n    const type',
      ],
    );
    expect(compare(here, other, recording).differences).toEqual([]);
  });

  it('the crop that issue #236 added to the lists of units does not hide the rest', async () => {
    const FEWER: Change[] = [
      ['src/world.ts', 'iced: number[] = CROPS.map(', 'iced: number[] = CROPS.slice(0, 3).map('],
      ['src/seeds.ts', '  CROPS.map(({ start }, crop)', '  CROPS.slice(0, 3).map(({ start }, crop)'],
    ];
    const same = compare(await versionWith('fewer', ...FEWER), here, recording);
    expect([same.differences, same.onlyHere.size, same.ticks]).toEqual([[], 0, play(here, recording).ticks]);
    const another = await versionWith('fewer still', ...FEWER, ['src/world.ts', 'killer.kills++', 'killer.kills += 2']);
    expect(compare(another, here, recording).differences[0].field).toMatch(/^estado\.players\.\d\.kills$/);
    // Whoever did not know it had none of it: units of it are a difference.
    const some = await versionWith('some', ['src/seeds.ts', 'seeds.includes(crop as CropKind) ? start : 0', 'start']);
    expect(compare(await versionWith('fewest', ...FEWER), some, recording).differences[0].field).toBe('estado.stock.3');
  });

  it('a field that only one version has does not hide the rest', async () => {
    const without = await versionWith('field', ['src/hash.ts', '      burn: number,\n', '']);
    const gone = compare(here, without, recording);
    expect([gone.differences, [...gone.onlyBase], [...gone.onlyHere]]).toEqual([[], ['estado.enemies.*.burn'], []]);
    expect([...compare(without, here, recording).onlyHere]).toEqual(['estado.enemies.*.burn']);
  });
});

/** Commits the simulation as it is in this folder, with changes or without them, and touches no branch nor index. */
function commitWith(...changes: Change[]): string {
  const env = {
    ...process.env,
    GIT_INDEX_FILE: join(LAB, 'index'),
    // Without a date of its own, each run would leave another commit in the repository.
    ...Object.fromEntries(
      ['AUTHOR', 'COMMITTER'].flatMap((who) => [
        [`GIT_${who}_NAME`, 'test'],
        [`GIT_${who}_EMAIL`, 'test@example.invalid'],
        [`GIT_${who}_DATE`, '2026-01-01T00:00:00Z'],
      ]),
    ),
  };
  const git = (args: string[], input = ''): string =>
    execFileSync('git', args, { cwd: ROOT, env, input, encoding: 'utf8' }).trim();
  rmSync(env.GIT_INDEX_FILE, { force: true });
  git(['add', 'packages/shared', 'tsconfig.base.json']);
  for (const change of changes) {
    const blob = git(['hash-object', '-w', '--stdin'], changed(change));
    git(['update-index', '--cacheinfo', `100644,${blob},packages/shared/${change[0]}`]);
  }
  const commit = git(['commit-tree', '-p', 'HEAD', '-m', 'test', git(['write-tree'])]);
  extracted.push(commit);
  return commit;
}
const extracted: string[] = [];

describe('the command', { timeout: 60_000 }, () => {
  afterAll(() => {
    for (const commit of extracted) rmSync(join(OUT, commit), { recursive: true, force: true });
  });
  const LESS_FOOD = beast('if (w.tick === 435) w.food -= 1;');

  it('--contra says IGUAL against a commit that plays the same', async () => {
    const { ok, text } = await repetir(['--contra', commitWith()], { games: 2 });
    expect(text).toMatch(/^ok IGUAL en cada tick · 2 partidas · \d{4,} ticks · hash [0-9a-f]{12}$/m);
    expect(ok).toBe(true);
  });

  it('--contra says DISTINTO against a commit with another rule, with the tick and the field, and saves that game', async () => {
    const commit = commitWith(LESS_FOOD);
    const { ok, text } = await repetir(['--contra', commit], { games: 2 });
    expect(text).toContain('DISTINTO en 2 de 2 partidas');
    expect(text).toMatch(/primera diferencia: hungry, .*, tick 435 /);
    const [, base, copy] = /^ {2}estado\.food +([\d.]+) +([\d.]+)$/m.exec(text)!;
    expect(Number(copy) - Number(base)).toBeCloseTo(1, 9);
    expect(ok).toBe(false);

    const again = await repetir([join(OUT, 'diferencia.json'), '--contra', commit]);
    expect(again.text).toContain('tick 435 ');
    expect(again.ok).toBe(false);
  });

  /** `count` games on two machines, and what comes of joining what they leave. */
  async function share(name: string, commit: string, count: number): Promise<{ parts: string; joined: Report }> {
    const parts = join(LAB, name);
    for (const part of ['1/2', '2/2']) {
      const { ok, text } = await repetir(['--contra', commit, '--parte', part], { games: count, parts });
      expect(text).not.toMatch(/IGUAL|DISTINTO/);
      expect(ok).toBe(true);
    }
    return { parts, joined: await repetir(['--contra', commit, '--juntar', parts], { games: count }) };
  }

  it('several machines say what one would have said, or nothing if a part is missing', async () => {
    const commit = commitWith(LESS_FOOD);
    const { parts, joined } = await share('other', commit, 3);
    expect(joined.text).toContain('DISTINTO en 3 de 3 partidas');
    const file = join(OUT, 'diferencia.json'),
      left = readFileSync(file);
    rmSync(file);
    expect(joined).toEqual(await repetir(['--contra', commit], { games: 3 }));
    expect(readFileSync(file)).toEqual(left);

    const joinAs = (against: string): Promise<Report> =>
      repetir(['--contra', against, '--juntar', parts], { games: 3 });
    expect((await joinAs('HEAD')).text).toContain('la parte 1 comparó otras versiones u otras partidas');
    rmSync(join(parts, 'parte-2-de-2/parte.json'));
    const { ok, text } = await joinAs(commit);
    expect(text).toContain('de las 2 partes faltan: 2 (hungry, 2 jugadores, semilla 1). Sin ellas no hay veredicto');
    expect(text).not.toMatch(/IGUAL|DISTINTO/);
    expect(ok).toBe(false);
  });

  it('several machines say IGUAL with the hash that one gives', async () => {
    const { joined } = await share('same', 'HEAD', 2);
    expect(joined).toEqual(await repetir(['--contra', 'HEAD'], { games: 2 }));
  });

  it('--contra does not say IGUAL when a field of the state is gone', async () => {
    const commit = commitWith(['src/hash.ts', '      burn: number,\n', '      burn: number,\n      gone: number,\n']);
    const { ok, text } = await repetir(['--contra', commit], { games: 1 });
    expect(text).toContain('sin comparar: estado.enemies.*.gone');
    expect(text).toContain('INCOMPLETO');
    expect(ok).toBe(false);
  });

  it('a recording without a single tick proves nothing', async () => {
    const path = join(LAB, 'empty.json');
    writeRecording(path, { code: 'abc123', recording: { ...recording, calls: new Uint8Array() } });
    for (const args of [[path], [path, '--contra', commitWith()]]) {
      const { ok, text } = await repetir(args);
      expect(text).toContain('no demuestra nada');
      expect(text).not.toContain('IGUAL');
      expect(ok).toBe(false);
    }
  });

  it('warns when the branch does not have everything the commit has', () => {
    expect([isBehind('HEAD'), isBehind(commitWith())]).toEqual([false, true]);
  });

  it('its exit code says how it went, and a file gives the hash of its state', () => {
    const path = join(LAB, 'game.json');
    writeRecording(path, { code: 'abc123', recording });
    const run = (...args: string[]): { status: number | null; stdout: string } =>
      spawnSync(process.execPath, ['scripts/repetir.ts', ...args], { cwd: ROOT, encoding: 'utf8' });
    const alone = run(path);
    expect(alone.stdout).toContain('grabada con el código abc123');
    expect(alone.stdout).toContain(`ok hash ${play(here, recording).hash}`);
    expect(alone.status).toBe(0);
    expect(run(path, '--contra', commitWith()).status).toBe(0);
    expect(run(path, '--contra', commitWith(LESS_FOOD)).status).toBe(1);
  });

  it.each([
    [[], 'hace falta un archivo o --contra'],
    [['--contra', 'nope'], '"nope" no es un commit'],
    [['--contra', '--help'], 'argument'],
    [['--contra', 'HEAD', '--parte', '3/2'], '"3/2" no vale'],
    [['--contra', 'HEAD', '--parte', '1/2', '--juntar', 'x'], '--parte no vale con --juntar'],
    [['--parte', '1/2', 'game.json'], 'solo valen con --contra, y sin archivo'],
    [['package.json'], 'no se puede leer package.json'],
    [['nope.json'], 'no se puede leer nope.json'],
  ])('explains what is wrong with %j', async (args, message) => {
    const { ok, text } = await repetir(args);
    expect(text).toContain(message);
    expect(ok).toBe(false);
  });
});
