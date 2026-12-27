import { join, relative } from 'node:path';
import { defineConfig, mergeConfig } from 'vitest/config';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import base from '../../vitest.config.ts';
import { BROWSER_TESTS, TEST_FILES } from '../files.mjs';

const ORDER = (process.env.ROMPER_ORDER ?? '').split(',');
// The copies may have other packages than the ones it names.
const { projects: _, ...common } = base.test!;

/** The files in the order they were asked for: the quickest first, because one failure is enough. */
class InOrder extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const place = ({ moduleId }: TestSpecification): number => ORDER.indexOf(relative(process.cwd(), moduleId));
    return files.toSorted((a, b) => place(a) - place(b));
  }
}

/** The configuration of the tests, as `pnpm romper` runs them in its copies. */
export default mergeConfig(
  defineConfig({ test: common }),
  defineConfig({
    test: {
      include: TEST_FILES,
      // The coverage of a file is that of its process. Those that open a browser run apart, uncovered, and share it.
      isolate: !ORDER.some((file) => BROWSER_TESTS.includes(file)),
      // Coverage is counted on the code Node runs, which must have everything in the same place as the file.
      experimental: { viteModuleRunner: false },
      sequence: { sequencer: InOrder },
      setupFiles: process.env.ROMPER_COVERAGE ? [join(import.meta.dirname, 'coverage.ts')] : [],
    },
  }),
);
