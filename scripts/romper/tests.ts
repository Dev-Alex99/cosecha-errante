import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, globSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import type { Guard } from '../orphans.ts';
import { testOf } from './folder.ts';

const CONFIG = 'scripts/romper/vitest.config.ts';

/** One of the two copies, with one thing running in it at most. */
export interface Lane {
  slot: 0 | 1;
  dir: string;
  guard: Guard;
}

export interface Ended {
  /** Null when it was killed. */
  code: number | null;
  output: string;
  late: boolean;
}

export async function run(lane: Lane, command: string, args: string[], env: object, limit: number): Promise<Ended> {
  // What Vitest and coverage tell their children would confuse these ones when this tool runs inside a test.
  const inherited = Object.entries(process.env).filter(([key]) => !/^(VITEST|NODE_V8_COVERAGE$|ROMPER_)/.test(key));
  const child = spawn(command, args, {
    cwd: lane.dir,
    env: { ...Object.fromEntries(inherited), NO_COLOR: '1', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  lane.guard.watch(lane.slot, child.pid);
  let output = '',
    late = false;
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (output += String(data)));
  const { promise, resolve, reject } = Promise.withResolvers<number | null>();
  const closed = once(child, 'close').catch(() => {});
  child.on('error', reject);
  child.on('exit', resolve);
  const killGroup = (): void => {
    try {
      process.kill(-child.pid!, 'SIGKILL');
    } catch {
      // Nobody is left in it.
    }
  };
  const timer = setTimeout(() => {
    late = true;
    killGroup();
  }, limit);
  try {
    const code = await promise;
    // Its last words can arrive after it, but a process it left behind would keep the pipe open.
    await Promise.race([closed, sleep(200)]);
    return { code, output, late };
  } finally {
    clearTimeout(timer);
    // A test cut half-way can leave its server running.
    killGroup();
    lane.guard.watch(lane.slot);
  }
}

export type Outcome =
  | { end: 'pass'; seconds: Map<string, number>; tests: number }
  | { end: 'fail'; file: string; test: string; late: boolean }
  | { end: 'broken' | 'hang'; reason: string };

interface Results {
  success: boolean;
  numPassedTests: number;
  testResults: {
    name: string;
    status: string;
    message: string;
    startTime: number;
    endTime: number;
    assertionResults: { status: string; fullName: string; failureMessages: string[] }[];
  }[];
}

interface Settings {
  workers: number;
  /** Milliseconds. */
  limit: number;
  coverage?: string;
}

/** Runs test files until one fails. Only a test that fails, or a file that cannot run its tests, counts as a failure. */
export async function runTests(lane: Lane, files: string[], { workers, limit, coverage }: Settings): Promise<Outcome> {
  const report = join(lane.dir, 'resultado.json');
  // That of the copy: the worktree can be in the middle of an edit or of a rebase. Those of the tests have none.
  const config = [lane.dir, join(import.meta.dirname, '../..')].map((dir) => join(dir, CONFIG)).find(existsSync)!;
  rmSync(report, { force: true });
  const args = ['node_modules/vitest/vitest.mjs', 'run', '--root', '.', '--config', config, `--maxWorkers=${workers}`];
  const { code, output, late } = await run(
    lane,
    process.execPath,
    [...args, '--bail=1', '--reporter=json', `--outputFile=${report}`, ...files],
    { ROMPER_ORDER: files.join(), ...(coverage === undefined ? {} : { ROMPER_COVERAGE: coverage }) },
    limit,
  );
  if (late) return { end: 'hang', reason: `más de ${Math.round(limit / 1000)} s` };
  if (!existsSync(report)) return { end: 'broken', reason: lastLines(output) };
  const { success, numPassedTests, testResults } = JSON.parse(readFileSync(report, 'utf8')) as Results;
  const name = (path: string): string => relative(lane.dir, path);
  // The files that did not run after the first failure also say "failed", without a reason: they are not the culprit.
  for (const file of testResults) {
    const failed = file.assertionResults.find(({ status }) => status === 'failed');
    if (!failed) continue;
    const late = /timed out/i.test(failed.failureMessages.join('\n'));
    return { end: 'fail', file: name(file.name), test: failed.fullName, late };
  }
  const unloaded = testResults.find(({ status, message }) => status === 'failed' && message !== '');
  if (unloaded) {
    const { message } = unloaded;
    // The code did not even load: that is the compiler's business, whatever the types said.
    if (message.includes('SyntaxError')) return { end: 'broken', reason: message };
    return { end: 'fail', file: name(unloaded.name), test: firstLine(message), late: false };
  }
  if (code !== 0) {
    if (/Unhandled (Errors?|Rejection)/i.test(output))
      return { end: 'fail', file: files.join(), test: 'un error que nadie recoge', late: false };
    return { end: 'broken', reason: lastLines(output) };
  }
  if (!success || numPassedTests === 0) return { end: 'broken', reason: 'no se ejecutó ninguna prueba' };
  const seconds = new Map(testResults.map((f) => [name(f.name), (f.endTime - f.startTime) / 1000]));
  return { end: 'pass', seconds, tests: numPassedTests };
}

const firstLine = (text: string): string => text.trim().split('\n')[0];
const lastLines = (text: string): string => text.trim().split('\n').slice(-5).join('\n');

interface Range {
  startOffset: number;
  endOffset: number;
  count: number;
}

/** Which test files go through each point of the code. */
export class Coverage {
  private readonly seen = new Map<string, { test: string; ranges: Range[] }[]>();

  /** Reads what the tests wrote when they ran in the copy `dir`. */
  constructor(folder: string, dir: string) {
    const here = `${pathToFileURL(dir).href}/`;
    for (const path of globSync('*/*.json', { cwd: folder })) {
      const test = testOf(path.split('/')[0]);
      const { result } = JSON.parse(readFileSync(join(folder, path), 'utf8')) as {
        result: { url: string; functions: { ranges: Range[] }[] }[];
      };
      for (const { url, functions } of result) {
        if (!url.startsWith(here)) continue;
        const file = decodeURIComponent(url.slice(here.length).split('?')[0]);
        const ranges = functions.flatMap((f) => f.ranges);
        this.seen.set(file, [...(this.seen.get(file) ?? []), { test, ranges }]);
      }
    }
    // Without this, a mistake here would look like code that no test runs.
    if (readdirSync(folder).length === 0 || this.seen.size === 0)
      throw new Error('no se pudo saber qué código ejecuta cada prueba');
  }

  through(file: string, offset: number): Set<string> {
    const tests = new Set<string>();
    for (const { test, ranges } of this.seen.get(file) ?? []) {
      const around = ranges.filter((r) => r.startOffset <= offset && offset < r.endOffset);
      const smallest = around.toSorted((a, b) => a.endOffset - a.startOffset - (b.endOffset - b.startOffset))[0];
      if (smallest && smallest.count > 0) tests.add(test);
    }
    return tests;
  }
}
