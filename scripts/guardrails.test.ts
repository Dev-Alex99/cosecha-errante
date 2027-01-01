import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Every guardrail has a case that breaks it: a rule nobody has seen fail may not be running at all. */
const ROOT = resolve(import.meta.dirname, '..');
const BIN = join(ROOT, 'node_modules/.bin');
const COPIED = [
  '.oxlintrc.json',
  'tsconfig.json',
  'tsconfig.base.json',
  'packages/shared/tsconfig.json',
  'packages/shared/test/tsconfig.json',
  'packages/server/tsconfig.json',
  'packages/client/tsconfig.json',
  'packages/shared/package.json',
  'packages/server/package.json',
  'packages/client/package.json',
  'scripts/files.mjs',
  'scripts/typecheck.mjs',
  'scripts/check-files.mjs',
];
// tsc rejects a project without files.
const PLACEHOLDERS = ['shared/src', 'shared/test', 'server/src', 'client/src'].map((d) => `packages/${d}/ok.ts`);

const TOOLS = {
  tsc: () => [join(BIN, 'tsc'), '-p', 'packages/shared'],
  oxlint: (files: string[]) => [join(BIN, 'oxlint'), '--format=unix', ...files],
  typecheck: () => [process.execPath, 'scripts/typecheck.mjs'],
  'check-files': () => [process.execPath, 'scripts/check-files.mjs'],
};

let dir = '';

function place(file: string, code: string): void {
  const path = join(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, code);
}

/** Runs a tool in an empty copy of the repository layout, with the real configuration. */
function run(tool: keyof typeof TOOLS, files: string[]): string {
  const [command, ...args] = TOOLS[tool](files);
  const { status, stdout, stderr } = spawnSync(command, args, { cwd: dir, encoding: 'utf8' });
  return status === 0 ? 'ok' : stdout + stderr;
}

/** Runs a tool with one file placed there. */
function check(tool: keyof typeof TOOLS, file: string, code: string): string {
  place(file, code);
  const output = run(tool, [file]);
  rmSync(join(dir, file));
  return output;
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'ce-guardrails-'));
  for (const file of COPIED) cpSync(join(ROOT, file), join(dir, file));
  for (const file of PLACEHOLDERS) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), 'export {};\n');
  }
  symlinkSync(join(ROOT, 'node_modules'), join(dir, 'node_modules'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('shared does not compile with', () => {
  it.each([
    ['the DOM', 'export const x = document.title;', "'document'"],
    ['Node globals', 'export const x = process.argv;', "'process'"],
    ['Node modules', "export { readFileSync } from 'node:fs';", "'node:fs'"],
    ['timers', 'setTimeout(() => {}, 1);', "'setTimeout'"],
  ])('%s', (_name, code, culprit) => {
    const output = check('tsc', 'packages/shared/src/bad.ts', code);
    expect(output).toContain('error TS');
    expect(output).toContain(culprit);
  });

  it('nothing else: plain code compiles', () => {
    expect(check('tsc', 'packages/shared/src/good.ts', 'export const x: number = Math.sin(1);')).toBe('ok');
  });
});

describe('lint rejects', () => {
  const shared = 'packages/shared/src/bad.ts';
  const client = 'packages/client/src/bad.ts';
  const server = 'packages/server/src/bad.ts';

  const CASES = [
    ['Math.random in shared', shared, 'export const x = Math.random();', 'no-restricted-properties'],
    [
      'writing to a socket past the cap',
      server,
      'export const f = (ws: WebSocket) => ws.send(1);',
      'no-restricted-properties',
    ],
    ['the same in brackets', server, "export const f = (ws: WebSocket) => ws['send'](1);", 'no-restricted-properties'],
    ['the same destructured', server, 'export const f = ({ send }: WebSocket) => send(1);', 'no-restricted-properties'],
    ['destructured Math.random', shared, 'export const { random } = Math;', 'no-restricted-properties'],
    ['Date.now in shared', shared, 'export const x = Date.now();', 'no-restricted-globals'],
    ['new Date in shared', shared, 'export const x = new Date();', 'no-restricted-globals'],
    ['globalThis.Math in shared', shared, 'export const x = globalThis.Math.random();', 'no-restricted-globals'],
    ['destructured globalThis', shared, 'export const { Date: D } = globalThis;', 'no-restricted-globals'],
    ['aliased globalThis', shared, 'const g = globalThis;\nexport const x = new g.Date();', 'no-restricted-globals'],
    ['the DOM lib by directive', shared, '/// <reference lib="dom" />\nexport {};', 'triple-slash-reference'],
    ['Node types by directive', shared, '/// <reference types="node" />\nexport {};', 'triple-slash-reference'],
    [
      'files by directive',
      shared,
      '/// <reference path="../../server/src/a.ts" />\nexport {};',
      'triple-slash-reference',
    ],
    ['performance in shared', shared, 'export const x = performance.now();', 'no-restricted-globals'],
    ['packages in shared', shared, "export * from 'pixi.js';", 'no-restricted-imports'],
    ['server files in shared', shared, "export * from '../../server/src/rooms.ts';", 'no-restricted-imports'],
    ['the server from the client', client, "export * from '@ce/server';", 'no-restricted-imports'],
    ['server files from the client', client, "export * from '../../server/src/rooms.ts';", 'no-restricted-imports'],
    [
      'a process that nobody ends in a test of the server',
      'packages/server/test/bad.test.ts',
      "import { spawn } from 'node:child_process';\nspawn('node');",
      'no-restricted-imports',
    ],
    ['drawing shapes with Pixi', client, "export { Graphics } from 'pixi.js';", 'no-restricted-imports'],
    [
      'an object of Pixi that draws by itself',
      client,
      "import { RenderContainer } from 'pixi.js';\nexport const x = new RenderContainer({});",
      'no-restricted-imports',
    ],
    ['a filter of Pixi', client, "export { BlurFilter } from 'pixi.js';", 'no-restricted-imports'],
    [
      'all of Pixi at once',
      client,
      "import * as pixi from 'pixi.js';\nexport const x = pixi;",
      'no-restricted-imports',
    ],
    [
      'a mask',
      client,
      'export const f = (one: { mask: unknown }) => void (one.mask = null);',
      'no-restricted-properties',
    ],
    [
      'a mask, by its method',
      client,
      'export const f = (one: { setMask(how: object): void }) => one.setMask({});',
      'no-restricted-properties',
    ],
    [
      'the filters of something',
      client,
      'export const f = (one: { filters: unknown[] }) => void (one.filters = []);',
      'no-restricted-properties',
    ],
    ['the client from the server', server, "export * from '@ce/client';", 'no-restricted-imports'],
    ['client files from the server', server, "export * from '../../client/src/net.ts';", 'no-restricted-imports'],
    ['shared files by path', client, "export * from '../../shared/src/world.ts';", 'no-restricted-imports'],
    ['unhandled promises', server, 'Promise.resolve(1);', 'no-floating-promises'],
    [
      'a drawing that is taken for granted',
      'packages/client/src/render/bad.ts',
      'export const first = ({ body }: { body?: number[] }) => body![0];',
      'no-non-null-assertion',
    ],
    ['files over the size cap', client, 'export {};\n'.repeat(501), 'max-lines'],
  ] as const;
  /** Where each case is written: they all go through one run, because starting the tool takes longer than its work. */
  const files = CASES.map(([, file], i) => file.replace('bad', `bad${i}`));
  let output: string[];
  beforeAll(() => {
    files.forEach((file, i) => place(file, CASES[i][2]));
    output = run('oxlint', files).split('\n');
    for (const file of files) rmSync(join(dir, file));
  });

  it.each(CASES.map(([name, , , rule], i) => [name, files[i], rule]))('%s', (_name, file, rule) => {
    expect(output.filter((line) => line.startsWith(file)).join('\n')).toContain(rule);
  });

  it('an import cycle in shared', () => {
    expect(check('oxlint', shared, "export * from './bad.ts';")).toContain('no-cycle');
  });

  it('nothing in ordinary code', () => {
    const code = "import { helper } from './helper.ts';\nexport const x = helper(Math.floor(1.5));\n";
    expect(check('oxlint', shared, code)).toBe('ok');
    expect(check('oxlint', client, "export * from '@ce/shared';\nexport const x = Math.random();\n")).toBe('ok');
  });
});

describe('typecheck covers', () => {
  const badTest = "import { it } from 'vitest';\nit('a', () => {\n  const x: number = 'a';\n  void x;\n});\n";

  it.each(['client', 'server', 'shared'])('the tests of %s', (name) => {
    const output = check('typecheck', `packages/${name}/test/bad.test.ts`, badTest);
    expect(output).toContain('bad.test.ts');
    expect(output).toContain('TS2322');
  });

  it('every file: one that belongs to no tsconfig fails', () => {
    expect(check('typecheck', 'packages/tools/test/a.test.ts', badTest)).toContain(
      'no tsconfig.json includes this file',
    );
    expect(check('typecheck', 'packages/server/src/a.js', 'export {};')).toContain(
      'no tsconfig.json includes this file',
    );
  });

  it('nothing else: a correct client test passes', () => {
    const code = "import { expect, it } from 'vitest';\nit('a', () => expect(document.title).toBe(''));\n";
    expect(check('typecheck', 'packages/client/test/good.test.ts', code)).toBe('ok');
  });
});

describe('check-files rejects', () => {
  // Assembled here because the check reads this file too.
  const disable = `${'oxlint'}-disable`;
  const code = 'export const x = Math.random();\n';
  const file = 'packages/shared/src/bad.ts';

  it.each([
    ['a bare directive', `// ${disable}-next-line\n`],
    ['a bare block directive', `/* ${'eslint'}-disable */\n`],
    ['a directive split over lines', `/*\n  ${disable}\n*/\n`],
    ['a rule without a reason', `// ${disable}-next-line no-restricted-properties\n`],
    ['an empty reason', `/* ${disable} no-restricted-properties -- */\n`],
    ['a reason without a rule', `// ${disable}-next-line -- needed here\n`],
  ])('%s', (_name, directive) => {
    expect(check('check-files', file, directive + code)).toContain('name the rule and the reason');
  });

  it.each([
    'packages/server/test/a.spec.ts',
    'packages/client/src/a.test.ts',
    'packages/server/test/a.test.js',
    'packages/shared/src/__tests__/a.ts',
  ])('a test that would never run: %s', (path) => {
    expect(check('check-files', path, 'export {};\n')).toContain('Vitest does not run this test');
  });

  it.each([
    ['the client from shared', 'shared', "import '../../client/src/hud.ts';"],
    ['the client from the server, by its path', 'server', "readFileSync('packages/client/src/hud.ts');"],
    ['the server from the client', 'client', "await import('@ce/server');"],
  ])('a test that uses a package its own does not: %s', (_name, owner, line) => {
    expect(check('check-files', `packages/${owner}/test/a.ts`, line)).toContain(`${owner} does not use`);
  });

  it('nothing else: a justified exception and a test in its place pass', () => {
    const directive = `// ${disable}-next-line no-restricted-properties -- agreed in the issue\n`;
    expect(check('check-files', file, directive + code)).toBe('ok');
    expect(check('oxlint', file, directive + code)).toBe('ok');
    const usual = "import '@ce/shared';\nimport '../src/a.ts';\nimport '../../client/src/a.ts';\n";
    expect(check('check-files', 'packages/client/test/a.test.ts', usual)).toBe('ok');
  });
});

describe('the repository', () => {
  it('has no trace of npm or yarn lockfiles', () => {
    const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    expect(tracked.filter((f) => /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock)$/.test(f))).toEqual([]);
  });
});
