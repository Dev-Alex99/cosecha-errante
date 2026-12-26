import { defineConfig, type TestProjectInlineConfiguration } from 'vitest/config';
import { BROWSER_TESTS } from './scripts/files.mjs';
import Slowest from './scripts/slowest.ts';

/**
 * Starting a process for each file is most of what a small one costs. Those of a project that is not isolated run one
 * after another in the same process, and what one leaves behind reaches the next.
 */
const project = (name: string, include: string[], isolate: boolean, exclude: string[] = []) =>
  ({ extends: true, test: { name, include, exclude, isolate } }) satisfies TestProjectInlineConfiguration;

export default defineConfig({
  test: {
    // They run in the order of their names. The longest first, or one of them would be left alone at the end.
    projects: [
      // They share one Chrome: see scripts/ver/shared.ts.
      project('1 browser', BROWSER_TESTS, false),
      project('2 tools', ['scripts/**/*.test.ts'], true, BROWSER_TESTS),
      project('3 rules', ['packages/{shared,server}/test/**/*.test.ts'], false),
      // They replace modules and globals of the page.
      project('4 client', ['packages/client/test/**/*.test.ts'], true),
    ],
    reporters: ['default', new Slowest()],
    // Same limit however vitest is started: the machine is shared by several agents.
    maxWorkers: 2,
    // For what waits for the real clock. Generous: a busy machine that draws by software takes seconds to do anything.
    expect: { poll: { timeout: 10_000 } },
    // The tests that run at once in a file are waiting for the real clock, not working. In CI the processor also draws.
    maxConcurrency: process.env.CI ? 4 : 12,
    // Node loads the code itself, as in the server. Vite's loader makes every call between files slower, and the games of the
    // tests took twice as long.
    experimental: { viteModuleRunner: false },
  },
});
