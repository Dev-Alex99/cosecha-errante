import { join, relative } from 'node:path';
import { defineConfig, mergeConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import base from '../../vitest.config.ts';

/** The files in the order they were asked for: the quickest first, because one failure is enough. */
class InOrder extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const order = (process.env.ROMPER_ORDER ?? '').split(',');
    const place = ({ moduleId }: TestSpecification): number => order.indexOf(relative(process.cwd(), moduleId));
    return files.toSorted((a, b) => place(a) - place(b));
  }
}

/** The configuration of the tests, as `pnpm romper` runs them in its copies. */
export default mergeConfig(
  base,
  defineConfig({
    test: {
      // Coverage is counted on the code Node runs, which must have everything in the same place as the file.
      experimental: { viteModuleRunner: false },
      sequence: { sequencer: InOrder },
      setupFiles: process.env.ROMPER_COVERAGE ? [join(import.meta.dirname, 'coverage.ts')] : [],
    },
  }),
);
