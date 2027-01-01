import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { StrategyName } from '../../packages/shared/test/strategies.ts';

export interface Cost {
  /** Of a tick with its bots, in ten-thousandths of a fixed piece of work: see play.ts. */
  tick: number;
  /** The same without them: what a room of the server pays, and whoever plays alone. Most of `tick` is the bots thinking. */
  game: number;
  /** The function V8 had to compile again most times, because what it had assumed about its data was no longer true. */
  again: { name: string; times: number };
}

/**
 * On 2026-12-26, in 18 runs on fast and slow cores, idle or shared with three programs that never stop: from 8.0 to 9.6
 * and from 7 to 10. With the mistake of 5f77c86, which made games take twice as long to play: from 13.2 to 18.6 and from
 * 50 to 73. More enemies or more bots also cost: if that is what was wanted, measure again and say so in the PR.
 * `game`, on 2027-01-01, in the same conditions: from 3.5 to 6.1. With a shell that is worked out each time it is asked for, 22.
 */
export const LIMIT = { tick: 13, game: 8, again: 30 };

/** What V8 says each time it throws away the code of a function. Those without a name are told apart by their address. */
export function mostCompiled(trace: string): Cost['again'] {
  const times = new Map<string, number>();
  for (const [, name, address] of trace.matchAll(/begin\. deoptimizing \w+ <JSFunction (?:(\S+) )?\(sfi = (\w+)\)/g)) {
    const key = name ?? address;
    times.set(key, (times.get(key) ?? 0) + 1);
  }
  const [name, most] = [...times].toSorted(([, a], [, b]) => b - a)[0] ?? ['', 0];
  return { name: name.startsWith('0x') ? 'a function without a name' : name, times: most };
}

/**
 * The one of the bands and the one that uses everything. Each one in its own process: together, V8 sees every shape from
 * the start, and what makes one of them twice as slow does not show.
 */
const STRATEGIES = ['medio', 'adaptativa'] as const satisfies StrategyName[];

/**
 * Plays with a copy of packages/shared, and keeps the worst of the two strategies. The busier the machine, the further
 * off each figure may be: the same commit has given from 7.3 to 11.8. What does not change is which of two versions, played
 * one after the other, costs more.
 */
export async function measureCost(shared: string): Promise<Cost> {
  const play = join(import.meta.dirname, 'play.ts');
  const spend = async (...strategy: StrategyName[]) => {
    const { stdout } = await promisify(execFile)(process.execPath, ['--trace-deopt', play, shared, ...strategy], {
      maxBuffer: 256 * 1024 * 1024,
    });
    return { cost: Number(/^cost (.+)$/m.exec(stdout)?.[1]), again: mostCompiled(stdout) };
  };
  const [game, ...costs] = await Promise.all([spend(), ...STRATEGIES.map(async (strategy) => spend(strategy))]);
  return {
    tick: Math.max(...costs.map(({ cost }) => cost)),
    game: game.cost,
    again: costs.map(({ again }) => again).toSorted((a, b) => b.times - a.times)[0],
  };
}

/** What to say when it costs too much. */
export function costNotices({ tick, game, again }: Cost): string[] {
  const found: string[] = [];
  if (!(tick <= LIMIT.tick))
    found.push(`a tick of the simulation with its bots costs ${tick.toFixed(1)}, and the limit is ${LIMIT.tick}.`);
  if (!(game <= LIMIT.game))
    found.push(`a tick of the game alone costs ${game.toFixed(1)}, and the limit is ${LIMIT.game}.`);
  if (again.times > LIMIT.again)
    found.push(
      `the simulation makes V8 compile ${again.name} again and again: ${again.times} times, and the limit is ` +
        `${LIMIT.again}. Some object reaches it with another shape.`,
    );
  return found.map((text) => `SLOW  ${text} Is it your change? pnpm ritmo --contra origin/main`);
}
