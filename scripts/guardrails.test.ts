import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Every guardrail has a case that breaks it: a rule nobody has seen fail may not be running at all. */
const ROOT = resolve(import.meta.dirname, '..');
const BIN = join(ROOT, 'node_modules/.bin');
const CONFIGS = [
  '.oxlintrc.json',
  'tsconfig.base.json',
  'packages/shared/tsconfig.json',
  'packages/server/tsconfig.json',
  'packages/client/tsconfig.json',
];

let dir = '';

/** Runs a tool on one file placed in an empty copy of the repository layout, with the real configuration. */
function check(tool: 'oxlint' | 'tsc', file: string, code: string): string {
  const path = join(dir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, code);
  const args = tool === 'tsc' ? ['-p', join(dir, 'packages/shared')] : ['--format=unix', file];
  const { status, stdout, stderr } = spawnSync(join(BIN, tool), args, { cwd: dir, encoding: 'utf8' });
  rmSync(path);
  return status === 0 ? 'ok' : stdout + stderr;
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'ce-guardrails-'));
  for (const config of CONFIGS) cpSync(join(ROOT, config), join(dir, config));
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

  it.each([
    ['Math.random in shared', shared, 'export const x = Math.random();', 'no-restricted-properties'],
    ['destructured Math.random', shared, 'export const { random } = Math;', 'no-restricted-properties'],
    ['Date.now in shared', shared, 'export const x = Date.now();', 'no-restricted-globals'],
    ['new Date in shared', shared, 'export const x = new Date();', 'no-restricted-globals'],
    ['performance in shared', shared, 'export const x = performance.now();', 'no-restricted-globals'],
    ['packages in shared', shared, "export * from 'pixi.js';", 'no-restricted-imports'],
    ['server files in shared', shared, "export * from '../../server/src/rooms.ts';", 'no-restricted-imports'],
    ['the server from the client', client, "export * from '@ce/server';", 'no-restricted-imports'],
    ['server files from the client', client, "export * from '../../server/src/rooms.ts';", 'no-restricted-imports'],
    ['the client from the server', server, "export * from '@ce/client';", 'no-restricted-imports'],
    ['client files from the server', server, "export * from '../../client/src/net.ts';", 'no-restricted-imports'],
    ['shared files by path', client, "export * from '../../shared/src/world.ts';", 'no-restricted-imports'],
    ['unhandled promises', server, 'Promise.resolve(1);', 'no-floating-promises'],
    ['files over the size cap', client, 'export {};\n'.repeat(501), 'max-lines'],
  ])('%s', (_name, file, code, rule) => {
    expect(check('oxlint', file, code)).toContain(rule);
  });

  it('nothing in ordinary code', () => {
    const code = "import { helper } from './helper.ts';\nexport const x = helper(Math.floor(1.5));\n";
    expect(check('oxlint', shared, code)).toBe('ok');
    expect(check('oxlint', client, "export * from '@ce/shared';\nexport const x = Math.random();\n")).toBe('ok');
  });
});

describe('the repository', () => {
  it('has no trace of npm or yarn lockfiles', () => {
    const tracked = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n');
    expect(tracked.filter((f) => /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock)$/.test(f))).toEqual([]);
  });
});
