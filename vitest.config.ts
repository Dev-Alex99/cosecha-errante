import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts', 'scripts/**/*.test.ts'],
    // Same limit however vitest is started: the machine is shared by several agents.
    maxWorkers: 2,
  },
});
