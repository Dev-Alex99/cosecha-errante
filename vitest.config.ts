import { defineConfig } from 'vitest/config';
import { TEST_FILES } from './scripts/files.mjs';
import Slowest from './scripts/slowest.ts';

export default defineConfig({
  test: {
    include: TEST_FILES,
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
