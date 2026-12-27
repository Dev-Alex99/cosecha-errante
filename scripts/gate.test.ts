import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { slowNotice } from './gate.mjs';
import { problems, readPushes } from './push.ts';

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
