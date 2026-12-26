import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { slowNotice } from './gate.mjs';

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
