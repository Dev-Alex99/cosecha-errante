import { globSync, readFileSync } from 'node:fs';
import { defineConfig, type TestProjectInlineConfiguration } from 'vitest/config';
import { BROWSER_TESTS } from './scripts/files.mjs';
import ListOrder from './scripts/order.ts';
import Slowest from './scripts/slowest.ts';

/**
 * Starting a process for each file is most of what a small one costs. Those of a project that is not isolated run one
 * after another in the same two processes, and what one leaves behind reaches the next.
 */
const project = (name: string, include: string[], isolate: boolean, exclude: string[] = []) =>
  ({ extends: true, test: { name, include, exclude, isolate } }) satisfies TestProjectInlineConfiguration;

const PACKAGES = 'packages/*/test/**/*.test.ts';
/** What takes the place of a module must do so before any other file has loaded it. */
const MOCKING = globSync(PACKAGES).filter((file) => readFileSync(file, 'utf8').includes('vi.mock('));

export default defineConfig({
  test: {
    // They run in the order of their names. The longest first, or one of them would be left alone at the end.
    projects: [
      // They share one Chrome: see scripts/ver/shared.ts.
      project('1 browser', BROWSER_TESTS, false),
      project('2 tools', ['scripts/**/*.test.ts'], true, BROWSER_TESTS),
      project('3 packages', [PACKAGES], false, MOCKING),
      project('4 mocking', MOCKING, true),
    ],
    sequence: { sequencer: ListOrder },
    // What a test puts in the place of a global goes away with it.
    unstubGlobals: true,
    reporters: ['default', new Slowest()],
    // Same limit however vitest is started: the machine is shared by several agents.
    maxWorkers: 2,
    // For what waits for the real clock. Generous: a busy machine that draws by software takes seconds to do anything.
    expect: { poll: { timeout: 10_000 } },
    // A limit is for what hangs, not to judge how long something takes: `ritmo`, `medir` and SLOW do that. Some machines of
    // CI take up to eight times as long as here, and what only computes went over the five seconds of a test by default.
    ...(process.env.CI ? { testTimeout: 60_000, hookTimeout: 60_000 } : {}),
    // The tests that run at once in a file are waiting for the real clock, not working. In CI the processor also draws their
    // pages: with 12, some waited in vain for what they had asked of a page.
    maxConcurrency: process.env.CI ? 8 : 12,
    // Node loads the code itself, as in the server. Vite's loader makes every call between files slower, and the games of the
    // tests took twice as long.
    experimental: { viteModuleRunner: false },
  },
});
