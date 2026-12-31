import { relative } from 'node:path';
import type { Reporter, TestModule } from 'vitest/node';

/** Less than this is not worth looking at. */
const WORTH_SAYING_MS = 1000;
const SHOWN = 8;
/** The part of its limit from which a test is said, and how many of them. */
const CLOSE = 0.2,
  CLOSEST_SHOWN = 5;

const nameOf = (path: string): string => relative(process.cwd(), path).replace(/^.*\/|\.test\.ts$/g, '');

/**
 * Says at the end which test files took longest, so that whoever makes the gate slow finds out, and which tests came closest
 * to their limit, before a slow machine makes them fail. `verify` repeats it.
 */
export default class Slowest implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]): void {
    const slow = modules
      .map((m) => ({ file: nameOf(m.moduleId), ms: m.diagnostic().duration }))
      .filter(({ ms }) => ms >= WORTH_SAYING_MS)
      .toSorted((a, b) => b.ms - a.ms)
      .slice(0, SHOWN)
      .map(({ file, ms }) => `${file} ${(ms / 1000).toFixed(1)}s`);
    if (slow.length > 0) console.log(`    Slowest  ${slow.join(', ')}`);
    const close = modules
      .flatMap((m) =>
        [...m.children.allTests()].map((test) => {
          const limit = test.options.timeout ?? Infinity;
          return {
            test: `${nameOf(m.moduleId)}: ${test.name}`,
            limit,
            part: (test.diagnostic()?.duration ?? 0) / limit,
          };
        }),
      )
      .filter(({ part }) => part >= CLOSE)
      .toSorted((a, b) => b.part - a.part)
      .slice(0, CLOSEST_SHOWN);
    for (const { test, limit, part } of close)
      console.log(`    Closest  ${Math.round(part * 100)}% of ${limit / 1000}s ${test}`);
  }
}
