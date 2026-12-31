import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { TestModule } from 'vitest/node';
import { closestOf, slowestOf } from './gate.mjs';
import Slowest from './slowest.ts';

describe('the tests that take long', () => {
  it('are among the slowest, whichever part they are in', () => {
    const logs = ['\n    Slowest  medir 5.5s, ver 3.8s\n', 'nothing slow', '    Slowest  session 10.2s, repetir 2.5s'];
    expect(slowestOf(logs)).toBe('session 10.2s, medir 5.5s, ver 3.8s, repetir 2.5s');
    expect(slowestOf(['nothing slow'])).toBe('');
  });
  it('are known before they run out of time, by the part of their limit that they took', () => {
    const took = (name: string, duration: number, timeout?: number) => ({
      name,
      diagnostic: () => ({ duration }),
      options: { timeout },
    });
    const module = {
      moduleId: resolve('scripts/luz.test.ts'),
      diagnostic: () => ({ duration: 60_000 }),
      children: {
        allTests: () => [took('is seen, by day', 27_000, 90_000), took('ends', 15_000, 20_000), took('hangs', 500)],
      },
    } as unknown as TestModule;
    const said: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation((line) => void said.push(line));
    new Slowest().onTestRunEnd([module]);
    log.mockRestore();
    expect(closestOf([said.join('\n'), '    Closest  40% of 60s arte: packs'])).toEqual([
      '75% of 20s luz: ends',
      '40% of 60s arte: packs',
      '30% of 90s luz: is seen, by day',
    ]);
    expect(closestOf(['nothing slow'])).toEqual([]);
  });
});
