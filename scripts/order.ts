import { relative } from 'node:path';
import { BaseSequencer, type TestSpecification } from 'vitest/node';
import { BROWSER_TESTS } from './files.mjs';

/**
 * Those that open the game go in the order of their list. Vitest starts with the longest, but only where it remembers how
 * long they took: in CI it starts with the largest file, and `live` is one of the smallest.
 */
export default class ListOrder extends BaseSequencer {
  override async sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const place = ({ moduleId }: TestSpecification): number => {
      const at = BROWSER_TESTS.indexOf(relative(process.cwd(), moduleId));
      return at < 0 ? BROWSER_TESTS.length : at;
    };
    return (await super.sort(files)).toSorted((a, b) => place(a) - place(b));
  }
}
