import { defineConfig } from 'vitest/config';
import { TEST_FILES } from './scripts/files.mjs';

export default defineConfig({
  test: {
    include: TEST_FILES,
    // Same limit however vitest is started: the machine is shared by several agents.
    maxWorkers: 2,
    // Node loads the code itself, as in the server. Vite's loader makes every call between files slower, and the games of the
    // tests took twice as long.
    experimental: { viteModuleRunner: false },
  },
});
