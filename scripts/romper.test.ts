import { execFileSync, spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { copyWorktree } from './romper/copy.ts';
import { apply, mutationsOf } from './romper/mutations.ts';
import { describe as describeReport } from './romper/report.ts';
import { joinReports, resume, type Keyed } from './romper/resume.ts';
import { cleanLimit, romper, type Options, type Report, type Result } from './romper/run.ts';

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
    'packages/b/src/card.ts': 'export const card: { look?: number } = {\n  look: 1,\n};\n',
    'scripts/arte.test.ts': `
      import { expect, it } from 'vitest';
      import { card } from '../packages/b/src/card.ts';
      it('look', () => expect(card.look).toBe(1));`,
  });
  return dir;
}

const OPTIONS: Options = { against: 'main', places: [], cap: 60, seed: 1, browser: false };

it('without anything broken, the tests may take up to half of a long time, and never less than five minutes', () => {
  expect([110, 600, 1500].map((cap) => cleanLimit(cap) / 1000)).toEqual([300, 300, 750]);
});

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
      // Only a test of scripts/ looks at the cards.
      '2 sin esto: look: 1': 'scripts/arte.test.ts: look',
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

    // After writing the test of one of them, it only asks that one.
    place(dir, {
      'packages/a/test/lost.test.ts': `
        import { expect, it } from 'vitest';
        import { state, touch } from '../src/a.ts';
        it('lost', () => { touch(1); expect(state.lost).toBe(1); });`,
    });
    const said: string[] = [];
    const again = await romper(
      { ...OPTIONS, places: ['packages/a/src/a.ts:5-6'], last: report },
      (line) => said.push(line),
      dir,
    );
    expect(said).toEqual([
      expect.stringContaining('puedes seguir editando'),
      expect.stringContaining('sin romper nada, 1 pruebas en verde'),
    ]);
    expect(verdicts(again)).toEqual({
      '5 sin esto: state.seen = n;': 'packages/b/test/b.test.ts: b',
      '6 sin esto: state.lost = n;': 'packages/a/test/lost.test.ts: lost',
    });
    expect(describeReport(again, 1)).toMatch(/probadas 1 de 1 .*\nno se repiten 1 que la última vez/);
  });

  describe('what is left after the last time', () => {
    const [noticed, survived] = [{ is: 'noticed', by: 'a', late: false } as const, { is: 'survived' } as const];
    const keyed = (key: string, start: number): Keyed => {
      const [mutation] = mutationsOf('a.ts', `${' '.repeat(start)}a();`, new Set([1]));
      return { ...mutation, key };
    };
    const last = (rest: string, ...results: Result[]): Report => ({
      results,
      untried: ['untried'],
      kept: 0,
      contents: { tests: { old: '1', other: '1' }, rest },
      browsed: null,
      seconds: 1,
    });
    const now = { tests: { old: '1', other: '2', new: '1' }, rest: 'now' };

    it('is what survived, was not tried or is new, wherever its line is now', ({ expect }) => {
      const before = last(
        'before',
        { ...keyed('settled', 1), verdict: noticed },
        { ...keyed('survived', 2), verdict: survived },
        { ...keyed('untried', 3), verdict: noticed },
        // Two that look the same: which one is which cannot be told.
        { ...keyed('twice', 4), verdict: noticed },
        { ...keyed('twice', 5), verdict: survived },
      );
      const all = ['new', 'settled', 'survived', 'untried', 'twice', 'twice'].map((key, i) => keyed(key, i + 10));
      const { kept, todo, onlyTests } = resume(all, now, before);
      expect(kept).toEqual([{ ...keyed('settled', 11), verdict: noticed }]);
      expect(todo.map(({ key }) => key)).toEqual(['new', 'survived', 'untried', 'twice', 'twice']);
      expect(onlyTests).toBeNull();
    });

    it('needs only the tests that changed if the code did not', ({ expect }) => {
      const before = last(
        'now',
        { ...keyed('twice', 1), verdict: noticed },
        { ...keyed('twice', 2), verdict: survived },
      );
      const both = [keyed('twice', 1), keyed('twice', 2)];
      const { todo, onlyTests } = resume(both, now, before);
      expect(todo).toEqual([keyed('twice', 2)]);
      expect(onlyTests?.changed).toEqual(new Set(['other', 'new']));
      // But not if any of the code changed, or if there is something that no test was ever asked about.
      expect(resume(both, { ...now, rest: 'changed' }, before)).toMatchObject({ onlyTests: null });
      expect(resume([...both, keyed('new', 3)], now, before)).toMatchObject({ onlyTests: null });
    });
  });

  it('copies what the tests wrote down to take less, and does not count it as code', ({ expect }) => {
    const dir = newRepository('notes'),
      copy = join(OUT, 'notes-copy');
    expect(copyWorktree(dir, copy)).toContain('packages/a/src/a.ts');
    expect(existsSync(join(copy, '.verify/situations.json'))).toBe(false);
    place(dir, { '.verify/situations.json': '{}', '.verify/other.json': '{}' });
    rmSync(copy, { recursive: true });
    expect(copyWorktree(dir, copy)).not.toContain('.verify/situations.json');
    expect(readdirSync(join(copy, '.verify'))).toEqual(['situations.json']);
  });

  it('can be shared out between machines, and what each one found is a single report again', async ({ expect }) => {
    const dir = newRepository('parts');
    const places = ['packages/a/src/a.ts:4-7'];
    const part = (n: number) => romper({ ...OPTIONS, places, part: { n, of: 2 } }, () => {}, dir);
    // One after another: they would not fit in the same folder.
    const parts = [await part(1), await part(2)];
    expect(parts.map(({ results }) => results.length)).toEqual([3, 2]);
    const report = joinReports(parts);
    expect(verdicts(report)).toEqual({
      '4 sin esto: state.on = true;': 'packages/a/test/a.test.ts: a',
      '5 sin esto: state.seen = n;': 'packages/b/test/b.test.ts: b',
      '6 sin esto: state.lost = n;': 'survived',
      '7 siempre cierto: n > 1': 'survived',
      '7 siempre falso: n > 1': 'survived',
    });
    // It can be gone on with where it was left.
    const { kept, todo } = resume(report.results, report.contents, report);
    expect([kept.length, todo.length]).toEqual([2, 3]);
    expect(() => joinReports([report, { ...report, contents: { ...report.contents, rest: 'other' } }])).toThrow(
      'no son del mismo código',
    );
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

  it('killed half-way, it leaves the worktree as it was and nothing running', async ({ expect, onTestFinished }) => {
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
    onTestFinished(() => void child.kill('SIGKILL'));
    const work = join(dir, '.verify/romper');
    const running = (): string[] =>
      spawnSync('ps', ['-eo', 'args'], { encoding: 'utf8' })
        .stdout.split('\n')
        .filter((args) => args.includes(work));
    // Not the real clock: vitest starts three times until then. It takes 1 s here, and in CI once more than 10.
    await expect.poll(() => globSync('*/*/waiting', { cwd: work }), { timeout: 50_000 }).toHaveLength(1);
    expect(running()).not.toEqual([]);

    child.kill('SIGKILL');
    await expect.poll(() => [readdirSync(work), running()]).toEqual([[], []]);
    expect(look()).toEqual(before);
  });
});
