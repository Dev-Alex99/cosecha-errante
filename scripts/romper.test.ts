import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { globSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apply, mutationsOf } from './romper/mutations.ts';
import { describe as describeReport } from './romper/report.ts';
import { romper, type Options, type Report } from './romper/run.ts';

const ROOT = resolve(import.meta.dirname, '..');
/** On disk and not in /tmp, which is memory. */
const OUT = join(ROOT, '.verify/romper-test');

describe('the ways of breaking the code', () => {
  /** What each one leaves of the code, on one line. */
  const broken = (source: string, lines?: number[], file = 'a.ts'): string[] => {
    const all = lines ?? source.split('\n').map((_, i) => i + 1);
    return mutationsOf(file, source, new Set(all)).map((m) => apply(source, m).replace(/\s+/g, ' ').trim());
  };

  it.each([
    ['a statement', 'a(); b();', ['{} b();', 'a(); {}']],
    [
      'a condition, but not what it does while it is asked',
      'if (n++) a();',
      ['if (((n++) || 1 > 0)) a();', 'if (((n++) && 0 > 1)) a();'],
    ],
    [
      'each part of an "and", and all of it',
      'if (a && b) { c(); }',
      ['if (((a && b) && 0 > 1)) { c(); }', 'if ((b)) { c(); }', 'if ((a)) { c(); }'],
    ],
    [
      'each part of an "or" inside a negation',
      'x = !(a || b);',
      ['{}', 'x = ((!(a || b)) || 1 > 0);', 'x = ((!(a || b)) && 0 > 1);', 'x = !((b));', 'x = !((a));'],
    ],
    [
      'a loop, without making it endless',
      'while (a) { b(); c(); }',
      ['while (((a) && 0 > 1)) { b(); c(); }', 'while (a) { {} c(); }', 'while (a) { b(); {} }'],
    ],
    ['what a short function does', 'const f = () => a();', ['const f = () => undefined;']],
    ['a property', 'const o = { a: 1, b };', ['const o = { b };', 'const o = { a: 1, };']],
    ['a case', 'switch (a) { case 1: b(); }', ['switch (a) { }', 'switch (a) { case 1: {} }']],
    ['nothing in declarations and types', 'type A = { a: 1 }; let a: A | null = null; function f(b = 1) {}', []],
  ])('%s', (_name, source, expected) => {
    expect(broken(source).toSorted()).toEqual(expected.toSorted());
  });

  it('only in the lines asked for, and not in what surrounds them', () => {
    const source = 'on(() => {\n  a();\n  b();\n});\nif (c) {\n  d();\n}';
    expect(broken(source, [2])).toEqual(['on(() => { {} b(); }); if (c) { d(); }']);
    expect(broken(source, [6])).toEqual(['on(() => { a(); b(); }); if (c) { {} }']);
  });

  it('not the pixels of a drawing, but yes the code next to them', () => {
    const source =
      "const D = {\n  a: {\n    mirror: true,\n    rows: [\n      '.a.',\n      'aaa',\n    ],\n  },\n};\nif (b) c();";
    const without = broken(source);
    const art = 'packages/client/src/art';
    for (const file of [`${art}/drawings.ts`, `${art}/drawings/tick.ts`]) {
      const left = broken(source, undefined, file);
      expect(left).toHaveLength(2);
      expect(without).toEqual(expect.arrayContaining(left));
      expect(broken('const D = { a: `\n.a.\naaa` };', undefined, file)).toEqual([]);
    }
    // In any other file, a list or an object may be a rule of the game.
    expect(broken(source, undefined, `${art}/atlas.ts`)).toHaveLength(7);
  });

  it('in the right place after letters of any size', () => {
    expect(broken("const ñ: 'año 🌽' | '' = 'á🌽'; a();")).toEqual(["const ñ: 'año 🌽' | '' = 'á🌽'; {}"]);
  });
});

const place = (dir: string, files: Record<string, string>): void => {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
};
const git = (dir: string, ...args: string[]): string =>
  execFileSync(
    'git',
    ['-c', 'user.name=a', '-c', 'user.email=a@example.com', '-c', 'core.hooksPath=/dev/null', ...args],
    {
      cwd: dir,
      encoding: 'utf8',
    },
  );

/** A repository with two packages, one of which uses the other, and changes without committing. */
function newRepository(name: string): string {
  const dir = join(OUT, name);
  const tsconfig = JSON.stringify({ extends: join(ROOT, 'tsconfig.base.json'), include: ['src'] });
  place(dir, {
    '.gitignore': 'node_modules\n.verify\n',
    'packages/a/package.json': '{ "name": "@x/a", "type": "module", "exports": "./src/a.ts" }',
    'packages/a/tsconfig.json': tsconfig,
    'packages/a/src/a.ts': 'export const old = (n: number): boolean => n > 1;\n',
    'packages/a/test/a.test.ts': `
      import { expect, it } from 'vitest';
      import { size, state, touch } from '../src/a.ts';
      it('a', () => { touch(1); expect(state.on).toBe(true); expect(size().n).toBe(1); });`,
    'packages/b/package.json': '{ "name": "@x/b", "type": "module", "dependencies": { "@x/a": "workspace:*" } }',
    'packages/b/tsconfig.json': tsconfig,
    'packages/b/src/b.ts': "export { state, touch } from '@x/a';\n",
    'packages/b/test/b.test.ts': `
      import { expect, it } from 'vitest';
      import { state, touch } from '../src/b.ts';
      it('b', () => { touch(1); expect(state.seen).toBe(1); });`,
  });
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
  mkdirSync(join(dir, 'packages/b/node_modules/@x'), { recursive: true });
  symlinkSync('../../../a', join(dir, 'packages/b/node_modules/@x/a'));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'base');
  place(dir, {
    'packages/a/src/a.ts': `export const old = (n: number): boolean => n > 1;
export const state = { on: false, seen: 0, lost: 0 };
export function touch(n: number): void {
  state.on = true;
  state.seen = n;
  state.lost = n;
  if (n > 1) state.lost = 2;
}
export const size = (): { n: number } => ({ n: 1 });
`,
    'packages/b/src/new.ts': 'export const list: number[] = [];\nlist.push(1);\n',
  });
  return dir;
}

const OPTIONS: Options = { against: 'main', places: [], cap: 60, seed: 1, browser: false };

describe.concurrent('pnpm romper', { timeout: 60_000 }, () => {
  beforeAll(() => rmSync(OUT, { recursive: true, force: true }));
  afterAll(() => rmSync(OUT, { recursive: true, force: true, maxRetries: 3 }));

  const verdicts = ({ results }: Report): Record<string, string> =>
    Object.fromEntries(
      results
        .toSorted((a, b) => a.line - b.line || a.start - b.start)
        .map(({ line, what, code, verdict }) => [
          `${line} ${what}: ${code}`,
          verdict.is === 'noticed' ? verdict.by : verdict.is,
        ]),
    );

  it('tells what a test notices, what none does, what none runs and what does not compile', async ({ expect }) => {
    const dir = newRepository('verdicts');
    const report = await romper(OPTIONS, () => {}, dir);
    expect(verdicts(report)).toEqual({
      '2 sin esto: on: false': 'rejected',
      '2 sin esto: seen: 0': 'rejected',
      '2 sin esto: lost: 0': 'rejected',
      // Nothing imports it.
      '2 sin esto: list.push(1);': 'unrun',
      '4 sin esto: state.on = true;': 'packages/a/test/a.test.ts: a',
      // Only the package that uses it notices: it must be reading the broken copy.
      '5 sin esto: state.seen = n;': 'packages/b/test/b.test.ts: b',
      '6 sin esto: state.lost = n;': 'survived',
      '7 siempre cierto: n > 1': 'survived',
      '7 siempre falso: n > 1': 'survived',
      // Its test would fail too, but nobody could have written this.
      '9 sin esto: n: 1': 'rejected',
    });
    expect(describeReport(report, 1)).toContain('packages/a/src/a.ts:6  sin esto: state.lost = n;');
    expect(readdirSync(join(dir, '.verify/romper'))).toEqual([]);
  });

  it('refuses to judge with tests that already fail', async ({ expect }) => {
    const dir = newRepository('failing');
    place(dir, {
      'packages/b/test/c.test.ts': "import { it } from 'vitest';\nit('c', () => { throw new Error('no'); });",
    });
    await expect(romper(OPTIONS, () => {}, dir)).rejects.toThrow(
      'fallan sin haber roto nada: packages/b/test/c.test.ts: c',
    );
  });

  it('killed half-way, it leaves the worktree as it was and nothing running', async ({ expect }) => {
    const dir = newRepository('killed');
    // Only once broken does it take longer than anyone waits for it here.
    place(dir, {
      'packages/a/test/slow.test.ts': `
        import { writeFileSync } from 'node:fs';
        import { it } from 'vitest';
        import { state, touch } from '../src/a.ts';
        it('c', { timeout: 90_000 }, async () => {
          touch(1);
          if (state.lost !== 0) return;
          writeFileSync('waiting', '');
          await new Promise((resolve) => setTimeout(resolve, 60_000));
        });`,
    });
    const code = 'packages/a/src/a.ts';
    const look = (): string[] => [git(dir, 'status', '--porcelain'), readFileSync(join(dir, code), 'utf8')];
    const before = look();
    const options: Options = { ...OPTIONS, places: [`${code}:6`] };
    const script = `
      const { romper } = await import(${JSON.stringify(join(ROOT, 'scripts/romper/run.ts'))});
      await romper(${JSON.stringify(options)}, console.log, ${JSON.stringify(dir)});`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: 'ignore' });
    const work = join(dir, '.verify/romper');
    const running = (): string[] =>
      spawnSync('ps', ['-eo', 'args'], { encoding: 'utf8' })
        .stdout.split('\n')
        .filter((args) => args.includes(work));
    await expect.poll(() => globSync('*/*/waiting', { cwd: work })).toHaveLength(1);
    expect(running()).not.toEqual([]);

    child.kill('SIGKILL');
    await expect.poll(() => [readdirSync(work), running()]).toEqual([[], []]);
    expect(look()).toEqual(before);
  });
});
