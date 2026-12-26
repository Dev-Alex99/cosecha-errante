import { relative } from 'node:path';
import type { Reporter, TestModule } from 'vitest/node';

/** Less than this is not worth looking at. */
const WORTH_SAYING_MS = 1000;
const SHOWN = 8;

/** Says at the end which test files took longest, so that whoever makes the gate slow finds out. `verify` repeats it. */
export default class Slowest implements Reporter {
  onTestRunEnd(modules: readonly TestModule[]): void {
    const slow = modules
      .map((m) => ({ file: relative(process.cwd(), m.moduleId), ms: m.diagnostic().duration }))
      .filter(({ ms }) => ms >= WORTH_SAYING_MS)
      .toSorted((a, b) => b.ms - a.ms)
      .slice(0, SHOWN)
      .map(({ file, ms }) => `${file.replace(/^.*\/|\.test\.ts$/g, '')} ${(ms / 1000).toFixed(1)}s`);
    if (slow.length > 0) console.log(`    Slowest  ${slow.join(', ')}`);
  }
}
