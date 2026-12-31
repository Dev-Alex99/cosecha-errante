import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { chmodSync, existsSync, globSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { TestSpecification, Vitest } from 'vitest/node';
import { BROWSER_TESTS, TEST_FILES, packageUses } from './files.mjs';
import { LANES, MACHINES, TEST_PHASES, changedFiles, outOfReach, slowNotice, slowestOf } from './gate.mjs';
import ListOrder from './order.ts';
import { problems, readPushes } from './push.ts';
import { LIMIT, costNotices, mostCompiled } from './ritmo/cost.ts';

const ROOT = resolve(import.meta.dirname, '..');

describe('the time of the gate', () => {
  it('says nothing while it is within its limit', () => {
    expect(slowNotice(25, 25, 1, 14)).toBeNull();
  });
  it('is said when it goes over, and a busy machine is not taken for a slow change', () => {
    expect(slowNotice(25.1, 25, 3, 14)).toMatch(/^SLOW {2}25\.1s, and the limit is 25s\. .*your change/);
    expect(slowNotice(40, 25, 11.4, 14)).toMatch(/busy \(load 11 on 14 cores\)/);
  });
});

describe('the tests that open the game', () => {
  it('run in the order of their list also where nobody knows how long they take, and before the rest', async () => {
    const spec = (file: string, name: string) => ({
      moduleId: join(ROOT, file),
      project: { name, config: { isolate: false, sequence: { groupOrder: 0 } } },
    });
    const files = [spec('scripts/gate.test.ts', '2'), ...BROWSER_TESTS.toReversed().map((file) => spec(file, '1'))];
    const order = new ListOrder({ cache: { getTestSpecificationResult: () => undefined } } as unknown as Vitest);
    const sorted = await order.sort(files as unknown as TestSpecification[]);
    expect(sorted.map(({ moduleId }) => relative(ROOT, moduleId))).toEqual([...BROWSER_TESTS, 'scripts/gate.test.ts']);
  });
});

describe('the machines of CI', () => {
  /** Every phase that runs, and every file of tests as many times as it does. */
  const all = (phases: string[]): string[] => {
    const files = globSync(TEST_FILES, { cwd: ROOT });
    return phases.flatMap((phase) => (TEST_PHASES[phase] ? files.filter(TEST_PHASES[phase]) : phase)).toSorted();
  };
  const here = all(LANES.flat());

  it('run between them the same as here, and nothing twice', () => {
    expect(all(Object.values(MACHINES).flat(2))).toEqual(here);
    expect(new Set(here).size).toBe(here.length);
    expect(here).toEqual(expect.arrayContaining(globSync(TEST_FILES, { cwd: ROOT })));
  });
  it('are those that CI starts, and the gate waits for all of them', () => {
    const jobs = readFileSync(join(ROOT, '.github/workflows/ci.yml'), 'utf8').split(/^ {2}(?=\w+:$)/m);
    const job = (name: string): string => jobs.find((text) => text.startsWith(`${name}:`)) ?? '';
    expect(job('checks')).toContain(`machine: [${Object.keys(MACHINES).join(', ')}]`);
    expect(job('checks')).toContain('run: pnpm verify ${{ matrix.machine }}');
    expect(job('verify')).toMatch(
      /needs: checks\n {4}if: always\(\)\n[^]*run: test "\$\{\{ needs\.checks\.result \}\}" = success/,
    );
    expect(job('publish')).toContain('needs: [verify, image]');
  });
  it('are asked for by their name, or nothing runs', () => {
    const { status, stderr } = spawnSync(process.execPath, ['scripts/verify.mjs', 'ninguna'], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    expect([status, stderr]).toEqual([1, expect.stringContaining('live, pages, measures, rest')]);
  });
});

describe('the tests that run apart', () => {
  it('exist, or their list would be out of date', () => {
    expect(BROWSER_TESTS.filter((file) => !existsSync(join(ROOT, file)))).toEqual([]);
  });
  it('are among the slowest, whichever part they are in', () => {
    const logs = ['\n    Slowest  medir 5.5s, ver 3.8s\n', 'nothing slow', '    Slowest  session 10.2s, repetir 2.5s'];
    expect(slowestOf(logs)).toBe('session 10.2s, medir 5.5s, ver 3.8s, repetir 2.5s');
    expect(slowestOf(['nothing slow'])).toBe('');
  });
});

// They need flock(1) and what /proc says. Without them there are no turns, and the next suite proves that.
const canTakeTurns = existsSync('/proc/self/fdinfo') && !spawnSync('flock', ['--version']).error;

// Nothing here lasts a fixed time: each command goes on when the test has seen what it was waiting for. The limits are only
// for what never comes.
const PATIENCE = { timeout: 20_000 };

describe.skipIf(!canTakeTurns)('the turns of the heavy commands, where there is flock and /proc', PATIENCE, () => {
  const lab = join(ROOT, '.verify/turn-test');
  const turn = join(ROOT, 'scripts/turn.sh');
  const { CI: _, TURN_TAKEN: __, ...clean } = process.env;
  const env = (lock: string) => ({ ...clean, TURN_LOCK: join(lab, lock) });
  beforeAll(() => {
    rmSync(lab, { recursive: true, force: true });
    for (const worktree of ['one', 'other']) mkdirSync(join(lab, worktree), { recursive: true });
  });
  /** Each one leads a group. If a test fails, what it started may be waiting for a turn that never comes. */
  const groups: ChildProcess[] = [];
  afterAll(() => {
    for (const { pid, exitCode, signalCode } of groups)
      if (pid !== undefined && exitCode === null && signalCode === null) process.kill(-pid, 'SIGKILL');
    rmSync(lab, { recursive: true, force: true });
  });

  /** Starts a command that waits for its turn in a worktree, and says what it has written so far. */
  const start = (worktree: string, lock: string, ...command: string[]) => startWith({}, worktree, lock, ...command);
  const startWith = (own: NodeJS.ProcessEnv, worktree: string, lock: string, ...command: string[]) => {
    const child = spawn('sh', [turn, ...command], {
      cwd: join(lab, worktree),
      env: { ...env(lock), ...own },
      detached: true,
    });
    groups.push(child);
    const said = { out: '', err: '' };
    child.stdout.on('data', (data) => (said.out += String(data)));
    child.stderr.on('data', (data) => (said.err += String(data)));
    return { child, said, ended: once(child, 'close') as Promise<[number | null, string | null]> };
  };

  it.concurrent('do not overlap, and whoever waits says for whom and gives back what its command does', async ({
    expect,
  }) => {
    const log = join(lab, 'log');
    const work = (name: string, code: number): string[] => [
      'sh',
      '-c',
      `echo ${name} in >>'${log}'; read -r _; echo ${name} out >>'${log}'; exit ${code}`,
    ];
    const first = start('one', 'pair', ...work('first', 0));
    await expect.poll(() => existsSync(log), PATIENCE).toBe(true);
    const second = start('other', 'pair', ...work('second', 3));
    await expect.poll(() => second.said.err, PATIENCE).toContain('esperando turno');
    first.child.stdin.end();
    second.child.stdin.end();
    expect([await first.ended, await second.ended]).toEqual([
      [0, null],
      [3, null],
    ]);
    expect(readFileSync(log, 'utf8')).toBe('first in\nfirst out\nsecond in\nsecond out\n');
    expect(first.said.err).toBe('');
    expect(second.said.err).toMatch(
      /^esperando turno: lo tiene \d+: sh -c echo first in .*turn-test\/one\)\nturno tras \d+ s/,
    );
    expect(second.said.err).toContain(` ${first.child.pid}: `);
  });

  // One of the programs that the script runs while it looks for a name is another one, that ends the holder first.
  it.concurrent.each(['sed', 'tr', 'readlink'])(
    'do not name who ended while it was being read, at %s',
    async (name) => {
      const lock = `gone ${name}`;
      const holder = start('one', lock, 'sh', '-c', 'echo held; exec sleep 600');
      await expect.poll(() => holder.said.out, PATIENCE).toBe('held\n');
      const bin = join(lab, `bin ${name}`);
      mkdirSync(bin);
      writeFileSync(
        join(bin, name),
        `#!/bin/sh\nkill "$HOLDER" 2>/dev/null\nwhile [ -e "/proc/$HOLDER" ]; do :; done\nPATH=\${PATH#*:} exec ${name} "$@"\n`,
        { mode: 0o755 },
      );
      const own = { PATH: `${bin}:${process.env.PATH}`, HOLDER: String(holder.child.pid) };
      const next = startWith(own, 'other', lock, 'echo', 'mine');
      expect(await next.ended).toEqual([0, null]);
      expect(next.said.out).toBe('mine\n');
      expect(next.said.err).toMatch(/^esperando turno: lo tiene otra orden pesada\nturno tras \d+ s .+\n$/);
    },
  );

  it.concurrent('are given back by a command that is killed, even if it leaves something running', async ({
    expect,
  }) => {
    // As a browser would be left.
    const script = `
      const { pid } = require('node:child_process').spawn('sleep', ['600'], { detached: true, stdio: 'ignore' });
      console.log(pid);
      process.stdin.resume();`;
    const dead = start('one', 'dead', process.execPath, '-e', script);
    await expect.poll(() => dead.said.out, PATIENCE).toMatch(/\n/);
    const left = Number(dead.said.out);
    try {
      const next = start('other', 'dead', 'echo', 'mine');
      await expect.poll(() => next.said.err, PATIENCE).toContain('esperando turno');
      expect(next.said.out).toBe('');
      dead.child.kill('SIGKILL');
      await next.ended;
      expect(next.said.out).toBe('mine\n');
    } finally {
      // It also says that it was still there.
      process.kill(left);
    }
  });

  it.concurrent('are not waited for by a command that another one starts, nor by one that already has it', async ({
    expect,
  }) => {
    // Through Node, as `verify` does: it does not hand down the file that holds the turn.
    const again = `require('node:child_process').spawnSync('sh', ['${turn}', 'echo', 'inside'], { stdio: 'inherit' })`;
    const nested = start('one', 'nested', process.execPath, '-e', again);
    await nested.ended;
    expect(nested.said).toEqual({ out: 'inside\n', err: '' });
  });

  it.concurrent.each([
    ['by its path', `flock "$TURN_LOCK" sh "$0" echo here; true`],
    ['by a relative one', `cd "$(dirname "$TURN_LOCK")"; flock ./"$(basename "$TURN_LOCK")" sh "$0" echo here; true`],
    ['through a link', `ln -s "$TURN_LOCK" "$TURN_LOCK.link"; flock "$TURN_LOCK.link" sh "$0" echo here; true`],
    ['with an open file', `exec 8>"$TURN_LOCK"; flock 8; sh "$0" echo here; true`],
  ])('are not waited for by whoever took it by hand, %s', async (how, script) => {
    const child = spawn('sh', ['-c', script, turn], { env: env(`hand ${how}`), detached: true });
    groups.push(child);
    const said: string[] = [];
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => said.push(String(data)));
    await once(child, 'close');
    expect(said).toEqual(['here\n']);
  });

  it.concurrent('are not taken for granted when the wait is cut short', async ({ expect }) => {
    const holder = start('one', 'cut', 'sh', '-c', 'echo held; read -r _');
    await expect.poll(() => holder.said.out, PATIENCE).toBe('held\n');
    const waits = start('other', 'cut', 'echo', 'mine');
    await expect.poll(() => waits.said.err, PATIENCE).toContain('esperando turno');
    // Its own flock, and not what the script runs just before.
    const waiting = () => {
      const [child] = readFileSync(`/proc/${waits.child.pid}/task/${waits.child.pid}/children`, 'utf8').split(' ');
      return { child, name: readFileSync(`/proc/${child}/comm`, 'utf8') };
    };
    await expect.poll(waiting, PATIENCE).toMatchObject({ name: 'flock\n' });
    process.kill(Number(waiting().child));
    const [code] = await waits.ended;
    expect(code).not.toBe(0);
    expect(waits.said.out).toBe('');
    expect(waits.said.err).not.toContain('turno tras');
    process.kill(-holder.child.pid!);
  });

  it.concurrent('do not exist in CI, nor for what only explains', async ({ expect }) => {
    const holder = start('one', 'held', 'sh', '-c', 'echo held; read -r _');
    await expect.poll(() => holder.said.out, PATIENCE).toBe('held\n');
    // The second is what a command says to those it starts.
    for (const own of [{ CI: 'true' }, { TURN_TAKEN: '1' }]) {
      const free = spawn('sh', [turn, 'true'], { env: { ...env('held'), ...own }, stdio: 'ignore' });
      expect(await once(free, 'close')).toEqual([0, null]);
    }
    // There is no such file from here, so it ends at once.
    const [code] = await start('other', 'held', 'node', 'scripts/ver.ts').ended;
    expect(code).toBe(1);
    expect(holder.child.exitCode).toBeNull();
    process.kill(-holder.child.pid!);
  });
});

describe('a heavy command', () => {
  const lab = join(ROOT, '.verify/turn-alone');
  const lock = join(lab, 'lock');
  const { CI: _, TURN_TAKEN: __, ...clean } = process.env;
  const run = (env: NodeJS.ProcessEnv) =>
    spawnSync('/bin/sh', [join(ROOT, 'scripts/turn.sh'), process.execPath, '-p', '"ran"'], {
      env: { ...clean, TURN_LOCK: lock, ...env },
      encoding: 'utf8',
    });
  beforeEach(() => {
    mkdirSync(join(lab, 'bin'), { recursive: true });
    for (const name of ['mkdir', 'dirname']) {
      const path = execFileSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' }).trim();
      symlinkSync(path, join(lab, 'bin', name));
    }
  });
  afterEach(() => rmSync(lab, { recursive: true, force: true }));

  // A folder in the place of the file, or a file in the place of its folder, also stops whoever is root.
  it.each([
    ['there is no flock', { PATH: join(lab, 'bin') }],
    ['the file cannot be written', { TURN_LOCK: lab }],
    ['its folder cannot be made', { TURN_LOCK: join(ROOT, 'package.json/lock') }],
  ])('runs without a turn, and says so, when %s', (_why, env) => {
    const { status, stdout, stderr } = run(env);
    expect({ status, stdout }).toEqual({ status: 0, stdout: 'ran\n' });
    expect(stderr).toMatch(/^sin turno: .+\n$/);
  });

  it('runs without a turn, and says so, when the disk knows nothing of locks', () => {
    writeFileSync(join(lab, 'bin/flock'), '#!/bin/sh\nexit 71\n', { mode: 0o755 });
    const { status, stdout, stderr } = run({ PATH: `${join(lab, 'bin')}:${process.env.PATH}` });
    expect({ status, stdout }).toEqual({ status: 0, stdout: 'ran\n' });
    expect(stderr).toMatch(/^sin turno: .+\n$/);
  });

  it('asks for its turn: every script that takes the machine', () => {
    const { scripts } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    const without = Object.keys(scripts).filter((name) => !scripts[name].startsWith('sh scripts/turn.sh '));
    // A new one that is light goes in this list.
    const light = [
      'dev',
      'arte',
      'arte:check',
      'build',
      'start',
      'typecheck',
      'format',
      'format:check',
      'lint',
      'prepare',
    ];
    expect(without.toSorted()).toEqual(light.toSorted());
  });
});

describe('the tests that a change cannot reach', () => {
  const uses = new Map([
    ['shared', new Set<string>()],
    ['server', new Set(['shared'])],
    ['client', new Set(['shared'])],
  ]);
  const left = (...changed: string[]) => outOfReach(changed, uses);

  it('are those of the packages that use nothing of what changed', () => {
    expect(left('packages/client/src/hud.ts', 'packages/client/test/hud.test.ts')).toEqual(['shared', 'server']);
    expect(left('packages/client/src/hud.ts', 'AGENTS.md', 'docs/arte/x.png', 'wiki/index.md')).toHaveLength(2);
    expect(left('packages/server/src/rooms.ts')).toEqual(['shared', 'client']);
    expect(left('packages/server/src/rooms.ts', 'packages/client/src/hud.ts')).toEqual(['shared']);
    expect(left('packages/client/src/hud.ts', 'packages/shared/src/world.ts')).toEqual([]);
  });

  it.each([
    ['a tool', 'scripts/ver.ts'],
    ['the dependencies', 'pnpm-lock.yaml'],
    ['a file next to the packages', 'packages/notes.ts'],
    ['a package that is gone', 'packages/old/src/a.ts'],
  ])('are none if %s changed too', (_, file) => {
    expect(left('packages/client/src/hud.ts', file)).toEqual([]);
  });

  it('are none if no code changed', () => {
    expect([left(), left('README.md')]).toEqual([[], []]);
  });

  it('depend on what each package.json says today', () => {
    expect(packageUses()).toEqual(uses);
  });
});

describe('the cost of the simulation', () => {
  const again = { name: 'distance', times: LIMIT.again };
  it('is only said when it goes over, or when the same function is compiled again and again', () => {
    expect(costNotices({ tick: LIMIT.tick, again })).toEqual([]);
    // What `verify` repeats at the end starts like this.
    expect(costNotices({ tick: 13.4, again: { ...again, times: 62 } })).toEqual([
      expect.stringMatching(/^SLOW {2}a tick of the simulation costs 13\.4, .*pnpm ritmo --contra origin\/main$/),
      expect.stringMatching(/^SLOW {2}.* compile distance again and again: 62 times/),
    ]);
    // It could not be measured.
    expect(costNotices({ tick: NaN, again })).toHaveLength(1);
  });

  it('counts each function apart, also those without a name', () => {
    const line = (what: string) =>
      `[bailout (kind: deopt-eager, reason: wrong map): begin. deoptimizing 0x1a <JSFunction ${what}>, <Code TURBOFAN>]\n`;
    const trace = [line('(sfi = 0xa1)'), line('step (sfi = 0xb2)'), line('(sfi = 0xc3)'), line('step (sfi = 0xb2)')];
    expect(mostCompiled(trace.join(''))).toEqual({ name: 'step', times: 2 });
    expect(mostCompiled(trace.slice(0, 1).join(''))).toEqual({ name: 'a function without a name', times: 1 });
    expect(mostCompiled('')).toMatchObject({ times: 0 });
  });
});

describe('the hook before a commit', () => {
  const lab = join(ROOT, '.verify/gate-test');
  beforeAll(() => mkdirSync(lab, { recursive: true }));
  afterAll(() => rmSync(lab, { recursive: true, force: true }));
  /** With a pnpm that only fails when it is asked for that script. */
  const commit = (failing: string) => {
    writeFileSync(join(lab, 'pnpm'), `#!/bin/sh\n[ "$2" != '${failing}' ] || { echo reason; exit 1; }\n`);
    chmodSync(join(lab, 'pnpm'), 0o755);
    return spawnSync('sh', [join(ROOT, '.githooks/pre-commit')], {
      env: { ...process.env, PATH: `${lab}:${process.env.PATH}` },
      encoding: 'utf8',
    });
  };

  it.each(['format:check', 'lint'])('ends by saying that nothing was committed if %s fails', (failing) => {
    const { status, stdout } = commit(failing);
    expect(status).toBe(1);
    expect(stdout.trim().split('\n').at(-1)).toMatch(/^COMMIT REJECTED: nothing was committed/);
  });
  it('is silent when all is well', () => {
    expect(commit('nothing')).toMatchObject({ status: 0, stdout: '' });
  });
});

describe('the hook before a push', () => {
  const lab = join(ROOT, '.verify/push-test');
  const dir = join(lab, 'here');
  const run = (...args: string[]) =>
    spawnSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com', '-c', 'core.editor=true', ...args], {
      cwd: dir,
      encoding: 'utf8',
    });
  const git = (...args: string[]): string => {
    const { status, stdout, stderr } = run(...args);
    if (status !== 0) throw new Error(`git ${args.join(' ')}: ${stderr}`);
    return stdout.trim();
  };
  const commit = (message: string, files: Record<string, string | null>): void => {
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      if (text === null) rmSync(join(dir, file));
      else writeFileSync(join(dir, file), text);
    }
    git('add', '-A');
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', message);
  };
  /** A branch that starts at a commit, with that name. */
  const branch = (name: string, from = 'origin/main') => git('switch', '-qC', name, from);
  const said = (ref = git('symbolic-ref', 'HEAD')): string =>
    problems({ ref, commit: git('rev-parse', ref) }, dir).join('\n');

  // Main got two files changed, a new one and another that ended as it was while the branch was being written.
  beforeAll(() => {
    rmSync(lab, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    execFileSync('git', ['init', '-q', '--bare', join(lab, 'remote')]);
    git('init', '-q', '-b', 'main');
    git('remote', 'add', 'origin', '../remote');
    commit('feat: start', { a: '1', b: '1', c: '1', twice: '1' });
    git('tag', 'old');
    commit('feat: more', { a: '2', new: '1', twice: '2' });
    commit('fix: as it was', { twice: '1' });
    commit('feat: even more', { b: '2' });
    git('push', '-q', 'origin', 'main');
    git('config', 'core.hooksPath', join(ROOT, '.githooks'));
  });
  afterAll(() => rmSync(lab, { recursive: true, force: true }));

  it('refuses a branch moved over a newer main without its files', () => {
    branch('moved', 'old');
    commit('feat: mine', { c: '2' });
    git('reset', '-q', '--soft', 'origin/main');
    git('-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'feat: mine');
    const { status, stderr } = run('push', 'origin', 'moved');
    expect(status).not.toBe(0);
    expect(stderr).toMatch(/^moved: it undoes the last 3 commits of origin\/main.*\n {4}b\n {4}a\n {2}Put/);
    expect(stderr).toContain('PUSH REJECTED: nothing was pushed.');
    // Also with more work on top, and even if some of it touches what is undone.
    commit('feat: more of mine', { a: '3' });
    expect(said()).toContain('it undoes the last 3 commits');
  });

  it('lets through a branch behind main, one on top of it, and one that says it goes back', () => {
    branch('behind', 'old');
    commit('wipe the board, and a fixup', { c: '2' });
    expect(run('push', 'origin', 'behind')).toMatchObject({ status: 0 });
    branch('ahead');
    commit('feat: without the new file, and with one of the others as it was', { new: null, a: '1' });
    expect(said()).toBe('');
    branch('back');
    commit('Revert "feat: even more"', { b: '1' });
    expect(said()).toBe('');
  });

  it('knows all that a branch changes, committed or not, and both places of what moves', () => {
    branch('changes', 'old');
    commit('feat: mine', { c: null, 'año/moved': '1' });
    writeFileSync(join(dir, 'b'), 'not committed');
    writeFileSync(join(dir, 'untracked'), '');
    // What main got meanwhile is not of the branch.
    expect(changedFiles(dir)!.toSorted()).toEqual(['año/moved', 'b', 'c', 'untracked']);
    git('checkout', '-q', 'b');
    rmSync(join(dir, 'untracked'));
    // There is no origin/main in it.
    expect(changedFiles(join(lab, 'remote'))).toBeNull();
  });

  it.each(['wip', 'WIP: all', 'wip2', 'fixup! feat: more', 'squash! feat: more'])(
    'refuses a commit "%s"',
    (message) => {
      branch('provisional');
      commit(message, { d: message });
      commit('feat: on top', { e: message });
      expect(said()).toMatch(new RegExp(`provisional commits.*\\n {4}[0-9a-f]+ ${message}$`));
    },
  );

  it('refuses a branch whose rebase is open, and no other', () => {
    branch('open', 'old');
    commit('feat: mine', { a: '3' });
    expect(run('rebase', 'origin/main').status).not.toBe(0);
    expect(said('refs/heads/open')).toContain('a rebase is open here');
    expect(said('HEAD')).toContain('a rebase is open here');
    expect(said('refs/heads/main~1')).toBe('');
    git('rebase', '--abort');
    expect(said('refs/heads/open')).toBe('');
  });

  it('does not look at tags nor at branches that are deleted', () => {
    const [none, some] = ['0'.repeat(40), 'a'.repeat(40)];
    const input = `refs/tags/v1 ${some} refs/tags/v1 ${none}\n(delete) ${none} refs/heads/x ${some}\nHEAD ${some} refs/heads/y ${none}\n`;
    expect(readPushes(input)).toEqual([{ ref: 'HEAD', commit: some }]);
  });
});
