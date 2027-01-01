import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { TEST_FILES } from '../files.mjs';
import { guard } from '../orphans.ts';
import { seeded } from '../ver/wire.ts';
import { addedLines, contentsOf, copyWorktree, type Contents, type Lines } from './copy.ts';
import { apply, mutationsOf, type Mutation } from './mutations.ts';
import { placeOf, resume } from './resume.ts';
import { Coverage, run, runTests, type Lane, type Outcome } from './tests.ts';

const ROOT = resolve(import.meta.dirname, '../..');

export interface Options {
  against: string;
  /** Lines to break instead of the added ones, each as `file`, `file:line` or `file:from-to`. */
  places: string[];
  /** Seconds in all. */
  cap: number;
  seed: number;
  /** Also run the tests that open the game in a browser on what the others miss. */
  browser: boolean;
  /** Only one of so many shares, for several machines. */
  part?: { n: number; of: number };
  /** The last report, to leave out what it says that a test notices or that does not compile. */
  last?: Report;
}

export type Verdict =
  /** A test failed, or did not end in its time. */
  | { is: 'noticed'; by: string; late: boolean }
  /** The type checker rejects it, so no test had to. */
  | { is: 'rejected'; why: string }
  /** The tests never ended: a loop, or a machine too busy to tell. */
  | { is: 'hung'; why: string }
  | { is: 'survived' }
  /** No test goes through that code. */
  | { is: 'unrun' }
  /** The tests could not run, which says nothing about them. */
  | { is: 'unknown'; why: string };

export interface Result extends Mutation {
  verdict: Verdict;
  /** What tells it apart from others, wherever its line is now. */
  key: string;
}

export interface Report {
  results: Result[];
  /** The keys of those there was no time for. */
  untried: string[];
  /** Of the results, how many come from the last report. */
  kept: number;
  contents: Contents;
  /** Of what the other tests missed, how much went through the browser. */
  browsed: { tried: number; of: number } | null;
  seconds: number;
}

/**
 * The tests of scripts/ that notice what is missing in a package, and need no browser. The rest are about the tools, or
 * read the text of the code: they fail because something changed, not because it is wrong.
 */
const TOOL_TESTS = ['arte', 'room-recording'].map((name) => `scripts/${name}.test.ts`);
/** Those that play the game in a browser. */
const GAME_TESTS = ['sound', 'live', 'ver'].map((name) => `scripts/${name}.test.ts`);

/** What opening a process for a test file takes. */
const START_SECONDS = 0.2;

const packageOf = (file: string): string => file.split('/').slice(0, 2).join('/');

/** Each package with those that use it, itself first: breaking one can be noticed in any of them. */
function usersOf(root: string): (name: string) => string[] {
  const manifests = globSync('packages/*/package.json', { cwd: root })
    .toSorted()
    .map((path) => ({
      dir: packageOf(path),
      ...(JSON.parse(readFileSync(join(root, path), 'utf8')) as {
        name: string;
        dependencies?: Record<string, string>;
      }),
    }));
  return (dir) => {
    const { name } = manifests.find((m) => m.dir === dir)!;
    return [dir, ...manifests.filter((m) => m.dependencies?.[name] !== undefined).map((m) => m.dir)];
  };
}

/** Always in the same order for the same seed: what does not fit in the time is always the end of the same list. */
function shuffle<T>(items: readonly T[], seed: number): T[] {
  const random = seeded(seed);
  return items
    .map((item) => ({ item, at: random() }))
    .toSorted((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

function linesAt(root: string, places: string[]): Lines {
  const lines: Lines = new Map();
  for (const place of places) {
    const [, file, from, to = from] = /^(.+?)(?::(\d+)(?:-(\d+))?)?$/.exec(place)!;
    if (!globSync('packages/*/src/**/*.ts', { cwd: root }).includes(file))
      throw new Error(`"${file}" no es un archivo de packages/*/src`);
    const last = readFileSync(join(root, file), 'utf8').split('\n').length;
    const wanted = lines.get(file) ?? new Set();
    for (let n = Number(from ?? 1); n <= Math.min(last, Number(to ?? last)); n++) wanted.add(n);
    lines.set(file, wanted);
  }
  return lines;
}

/** Throws when the tests or the types fail before breaking anything: nothing would mean anything after that. */
function mustPass(outcome: Outcome): asserts outcome is Extract<Outcome, { end: 'pass' }> {
  if (outcome.end === 'pass') return;
  throw new Error(
    `las pruebas fallan sin haber roto nada: ${outcome.end === 'fail' ? `${outcome.file}: ${outcome.test}` : outcome.reason}`,
  );
}

class Breaker {
  private readonly sources = new Map<string, string>();
  private readonly usersOf: (name: string) => string[];
  private readonly lanes: Lane[];
  private readonly root: string;

  constructor(root: string, lanes: Lane[]) {
    this.root = root;
    this.lanes = lanes;
    this.usersOf = usersOf(root);
  }

  private source(file: string): string {
    const known = this.sources.get(file) ?? readFileSync(join(this.lanes[0].dir, file), 'utf8');
    this.sources.set(file, known);
    return known;
  }

  /**
   * What it is, with the lines around it: the same wherever the rest of the file has moved it, and another one as soon as
   * somebody touches it.
   */
  key({ file, line, what, code }: Mutation): string {
    const around = this.source(file)
      .split('\n')
      .slice(Math.max(0, line - 2), line + 1);
    return [file, what, code, ...around.map((text) => text.trim())].join('\n');
  }

  mutations(lines: Lines): Mutation[] {
    return [...lines]
      .toSorted(([a], [b]) => (a < b ? -1 : 1))
      .flatMap(([file, n]) => mutationsOf(file, this.source(file), n));
  }

  users(files: string[]): string[] {
    return [...new Set(files.flatMap((file) => this.usersOf(packageOf(file))))];
  }

  /** What the compiler says, or null when it accepts the code. An unused name is no reason to reject it here. */
  async typeError(lane: Lane, packages: string[]): Promise<string | null> {
    for (const project of packages.flatMap((dir) => globSync(`${dir}{,/test}/tsconfig.json`, { cwd: this.root }))) {
      const args = [
        '-p',
        project,
        '--noEmit',
        '--noUnusedLocals',
        'false',
        '--noUnusedParameters',
        'false',
        '--pretty',
        'false',
      ];
      const { code, output, late } = await run(lane, join('node_modules', '.bin', 'tsc'), args, {}, 60_000);
      if (code !== 0) return late ? 'el comprobador de tipos no terminó' : output.trim().split('\n')[0];
    }
    return null;
  }

  /** Runs `action` with the code of the copy broken, and leaves it as it was. */
  async broken<T>(lane: Lane, mutations: Mutation[], action: () => Promise<T>): Promise<T> {
    const files = Map.groupBy(mutations, ({ file }) => file);
    try {
      for (const [file, all] of files) {
        // From the end, so that the places of the others stay valid.
        const code = all.toSorted((a, b) => b.start - a.start).reduce(apply, this.source(file));
        writeFileSync(join(lane.dir, file), code);
      }
      return await action();
    } finally {
      for (const file of files.keys()) writeFileSync(join(lane.dir, file), this.source(file));
    }
  }

  /** Works through the list with both copies until it ends or time is up. */
  async each<T>(items: readonly T[], until: number, work: (item: T, lane: Lane) => Promise<void>): Promise<void> {
    let next = 0;
    const loop = async (lane: Lane): Promise<void> => {
      while (next < items.length && performance.now() < until) await work(items[next++], lane);
    };
    await Promise.all(this.lanes.map(loop));
  }
}

const verdictOf = (outcome: Outcome): Verdict => {
  if (outcome.end === 'pass') return { is: 'survived' };
  if (outcome.end === 'fail') return { is: 'noticed', by: `${outcome.file}: ${outcome.test}`, late: outcome.late };
  return { is: outcome.end === 'hang' ? 'hung' : 'unknown', why: outcome.reason };
};

/**
 * What the tests get with nothing broken, in milliseconds. It is for what hangs, and a slow machine of CI needs five minutes
 * for all of them: the more there is for everything, the more it may take.
 */
export const cleanLimit = (cap: number): number => Math.max(300, cap / 2) * 1000;

/** The outermost ones: those inside another one have nothing left to change. */
function apart(mutations: Mutation[]): Mutation[] {
  const chosen: Mutation[] = [];
  for (const m of mutations.toSorted((a, b) => a.start - b.start || b.end - a.end))
    if (!chosen.some((c) => c.file === m.file && m.start < c.end && c.start < Math.max(m.end, m.start + 1)))
      chosen.push(m);
  return chosen;
}

/**
 * Breaks the code in one way at a time, in two copies of the worktree, and asks the tests that go through that place.
 * `say` receives what is worth knowing before the end.
 */
export async function romper(options: Options, say: (line: string) => void, root = ROOT): Promise<Report> {
  const started = performance.now();
  const deadline = started + options.cap * 1000;
  const lines = options.places.length > 0 ? linesAt(root, options.places) : addedLines(root, options.against);

  const home = join(root, '.verify/romper');
  mkdirSync(home, { recursive: true });
  const work = mkdtempSync(join(home, 'copias-'));
  const orphans = guard(work);
  try {
    const lanes = ([0, 1] as const).map((slot) => ({ slot, dir: join(work, String(slot)), guard: orphans }));
    let copied: string[] = [];
    for (const { dir } of lanes) {
      mkdirSync(dir, { recursive: true });
      copied = copyWorktree(root, dir);
    }
    const contents = contentsOf(lanes[0].dir, copied);
    say('copiado: puedes seguir editando mientras tanto, porque trabaja con los archivos como estaban ahora');
    const breaker = new Breaker(root, lanes);
    const all = breaker.mutations(lines).map((mutation) => ({ ...mutation, key: breaker.key(mutation) }));
    const { n, of } = options.part ?? { n: 1, of: 1 };
    // After shuffling, or one of them would get all of the file that takes longest.
    const share = shuffle(all, options.seed).filter((_, i) => i % of === n - 1);
    const { kept, todo, ...plan } = resume(share, contents, options.last);
    // The browser may notice what no other test does, changed or not.
    const onlyTests = options.browser ? null : plan.onlyTests;
    const done = (results: Result[], browsed: Report['browsed']): Report => {
      const tried = new Set(results.map(placeOf));
      return {
        results: [...kept, ...results],
        untried: todo.filter((mutation) => !tried.has(placeOf(mutation))).map(({ key }) => key),
        kept: kept.length,
        contents,
        browsed,
        seconds: (performance.now() - started) / 1000,
      };
    };
    if (todo.length === 0) return done([], null);

    const packages = breaker.users(todo.map(({ file }) => file));
    const error = await breaker.typeError(lanes[0], packages);
    if (error !== null) throw new Error(`los tipos fallan sin haber roto nada: ${error}`);
    // Those of the copy: whoever asked for this may be writing another one by now.
    const files = globSync(TEST_FILES, { cwd: lanes[0].dir }).toSorted();
    const near = files
      .filter((file) => packages.includes(packageOf(file)) || TOOL_TESTS.includes(file))
      .filter((file) => !onlyTests || onlyTests.changed.has(file));
    if (near.length === 0 && onlyTests)
      throw new Error('ni el código ni las pruebas han cambiado desde la última vez: saldría lo mismo');
    if (near.length === 0) throw new Error(`no hay pruebas en ${packages.join(', ')}`);
    const coverage = join(work, 'cobertura');
    mkdirSync(coverage);
    const clean = await runTests(lanes[0], near, { workers: 2, limit: cleanLimit(options.cap), coverage });
    mustPass(clean);
    const baseSeconds = (performance.now() - started) / 1000;
    say(`sin romper nada, ${clean.tests} pruebas en verde en ${baseSeconds.toFixed(0)} s`);
    const covered = new Coverage(coverage, lanes[0].dir);

    const record = new Map(near.map((file) => [file, { ran: 0, noticed: 0 }]));
    /** First those that notice most for what they take: one failure is enough. It changes who notices, never whether. */
    const worth = (file: string): number => {
      const { ran, noticed } = record.get(file)!;
      return (noticed + 1) / (ran + 1) / (START_SECONDS + clean.seconds.get(file)!);
    };
    const limitFor = (tests: string[]): number =>
      6000 + 3000 * tests.reduce((sum, file) => sum + (clean.seconds.get(file) ?? 10), 0);
    const results: Result[] = [];
    // The last check needs its time too: about half, because it does not write down what it goes through.
    const until = deadline - baseSeconds * 500;
    await breaker.each(todo, until, async (mutation, lane) => {
      const verdict = await breaker.broken(lane, [mutation], async (): Promise<Verdict | null> => {
        // If only tests changed, it was already known to compile.
        const why = onlyTests ? null : await breaker.typeError(lane, breaker.users([mutation.file]));
        if (why !== null) return { is: 'rejected', why };
        const through = covered.through(mutation.file, mutation.start);
        const tests = [...through].toSorted((a, b) => worth(b) - worth(a));
        const before = onlyTests?.before.get(placeOf(mutation));
        if (tests.length === 0) return before ?? { is: 'unrun' };
        const limit = limitFor(tests);
        const left = until - performance.now();
        const outcome = await runTests(lane, tests, { workers: 1, limit: Math.min(limit, left) });
        if (outcome.end === 'hang' && left < limit) return null;
        const failed = outcome.end === 'fail' ? outcome.file : null;
        for (const file of tests.slice(0, failed === null ? undefined : tests.indexOf(failed) + 1)) {
          record.get(file)!.ran++;
          if (file === failed) record.get(file)!.noticed++;
        }
        // That the tests that changed pass says nothing of the one that hung.
        if (outcome.end === 'pass' && (before?.is === 'hung' || before?.is === 'unknown')) return before;
        return verdictOf(outcome);
      });
      // Without one, time was up before the tests could answer.
      if (verdict) results.push({ ...mutation, verdict });
    });

    // With everything broken that no test is said to go through, they must still pass. That checks at once that it is
    // true, and that the tests that failed before did so because of what was broken.
    const unrun = apart(results.filter(({ verdict }) => verdict.is === 'unrun'));
    const check = await breaker.broken(lanes[0], unrun, () =>
      runTests(lanes[0], near, { workers: 2, limit: limitFor(near) }),
    );
    if (check.end !== 'pass') {
      mustPass(await runTests(lanes[0], near, { workers: 2, limit: limitFor(near) }));
      for (const result of results)
        if (result.verdict.is === 'unrun')
          result.verdict = { is: 'unknown', why: 'una prueba nota alguna de las que parecían no ejecutarse' };
    }

    let browsed: Report['browsed'] = null;
    if (options.browser) {
      const far = GAME_TESTS.filter((file) => files.includes(file));
      const missed = results.filter(({ verdict }) => verdict.is === 'survived' || verdict.is === 'unrun');
      const before = await runTests(lanes[0], far, { workers: 2, limit: 120_000 });
      mustPass(before);
      const count = (browsed = { tried: 0, of: missed.length });
      await breaker.each(missed, deadline, async (result, lane) => {
        const limit = Math.min(120_000, deadline - performance.now());
        const outcome = await breaker.broken(lane, [result], () => runTests(lane, far, { workers: 1, limit }));
        if (outcome.end === 'hang' && limit < 120_000) return;
        count.tried++;
        result.verdict = verdictOf(outcome);
      });
    }
    return done(results, browsed);
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
    orphans.dismiss();
  }
}
