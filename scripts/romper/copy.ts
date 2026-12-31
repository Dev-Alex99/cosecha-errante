import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, globSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** The lines of each file that are worth breaking. */
export type Lines = Map<string, Set<number>>;

const CODE = ':(glob)packages/*/src/**/*.ts';
/**
 * What a test wrote down to take less the next time, though git does not know it. Without it, that of the situations plays
 * all its games, and with coverage that is three quarters of a minute here and more than its limit in CI.
 */
const NOTES = ['.verify/situations.json'];

function git(root: string, ...args: string[]): string {
  try {
    return execFileSync('git', ['-c', 'core.quotePath=off', ...args], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (cause) {
    const reason = String((cause as { stderr?: string }).stderr ?? cause).trim();
    throw new Error(`git ${args[0]}: ${reason}`, { cause });
  }
}

const range = (from: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + i);

/** What this worktree adds since it parted from `ref`, committed or not. */
export function addedLines(root: string, ref: string): Lines {
  const base = git(root, 'merge-base', ref, 'HEAD').trim();
  const diff = git(
    root,
    'diff',
    '--unified=0',
    '--no-color',
    '--no-ext-diff',
    '--dst-prefix=b/',
    '-M',
    base,
    '--',
    CODE,
  );
  const lines: Lines = new Map();
  let current = new Set<number>();
  for (const line of diff.split('\n')) {
    const file = /^\+\+\+ b\/(.+?)\t?$/.exec(line)?.[1];
    if (file !== undefined) lines.set(file, (current = new Set()));
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk) for (const n of range(Number(hunk[1]), Number(hunk[2] ?? 1))) current.add(n);
  }
  // Git does not compare files it does not know yet: all of theirs are new.
  for (const file of git(root, 'ls-files', '--others', '--exclude-standard', '--', CODE).split('\n').filter(Boolean))
    lines.set(file, new Set(range(1, 100_000)));
  return lines;
}

/** What a copy was made of: the hash of each test file, and one of all the rest. */
export interface Contents {
  tests: Record<string, string>;
  rest: string;
}

export function contentsOf(dir: string, files: string[]): Contents {
  const hash = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex').slice(0, 16);
  const each = files.toSorted().map((file) => [file, hash(readFileSync(join(dir, file)))] as const);
  const isTest = ([file]: readonly [string, string]): boolean => file.endsWith('.test.ts');
  return { tests: Object.fromEntries(each.filter(isTest)), rest: hash(each.filter((e) => !isTest(e)).join()) };
}

/**
 * The files of a worktree as they are now, with their dependencies. Whatever happens there stays there. Returns their
 * names.
 */
export function copyWorktree(root: string, to: string): string[] {
  const known = git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z').split('\0').filter(Boolean);
  const files = [...new Set(known)].filter(
    (file) => !/^(docs|wiki)\/|\.md$/.test(file) && existsSync(join(root, file)),
  );
  for (const file of [...files, ...NOTES.filter((name) => existsSync(join(root, name)))]) {
    mkdirSync(dirname(join(to, file)), { recursive: true });
    cpSync(join(root, file), join(to, file));
  }
  linkModules(root, to);
  return files;
}

/** Gives a copy of the code the dependencies of a worktree. */
export function linkModules(root: string, to: string): void {
  symlinkSync(join(root, 'node_modules'), join(to, 'node_modules'));
  // Their links are relative: in the copy, @ce/shared is the shared of the copy.
  for (const modules of globSync('packages/*/node_modules', { cwd: root }))
    cpSync(join(root, modules), join(to, modules), {
      recursive: true,
      verbatimSymlinks: true,
      filter: (path) => !/\/\.vite[^/]*$/.test(path),
    });
}
