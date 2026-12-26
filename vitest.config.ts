import { defineConfig } from 'vitest/config';
import { TEST_FILES } from './scripts/files.mjs';

export default defineConfig({
  test: {
    include: TEST_FILES,
    // Same limit however vitest is started: the machine is shared by several agents.
    maxWorkers: 2,
  },
});
