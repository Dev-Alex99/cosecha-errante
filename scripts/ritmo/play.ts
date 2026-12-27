// Plays in a process of its own, whose output V8 also writes to: see cost.ts.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MAX_PLAYERS, TICK_RATE } from '../../packages/shared/src/index.ts';

/** Of each number of players. */
const GAMES = 2;

/** Of all the threads: the one that compiles and the one that collects garbage work for the simulation too. */
const spent = (): number => {
  const { user, system } = process.cpuUsage();
  return user + system;
};

/** Always the same work, of the kind the simulation does: walking lists, distances, small objects and sorting. */
function reference(): number {
  const bodies = new Map(
    Array.from({ length: 48 }, (_, id) => [id, { id, x: (id * 37) % 300, y: (id * 53) % 170, rests: id % 3 === 0 }]),
  );
  let sum = 0;
  for (let step = 0; step < 400; step++) {
    const near: { id: number; distance: number }[] = [];
    for (const body of bodies.values()) {
      let distance = Infinity,
        closest = body;
      for (const other of bodies.values()) {
        if (other === body || other.rests) continue;
        const d = Math.hypot(other.x - body.x, other.y - body.y);
        if (d < distance) [distance, closest] = [d, other];
      }
      if (distance > 4) {
        body.x += ((closest.x - body.x) / distance) * 0.7 + Math.sin(step + body.id);
        body.y += ((closest.y - body.y) / distance) * 0.7 + Math.cos(step * body.id);
      }
      if (distance < 30) near.push({ id: body.id, distance });
    }
    near.sort((a, b) => a.distance - b.distance);
    for (const { distance } of near.filter((n) => n.distance < 20)) sum += distance;
  }
  return sum;
}

type RunModule = typeof import('../../packages/shared/test/run.ts');
type StrategyName = import('../../packages/shared/test/strategies.ts').StrategyName;
const [shared, strategy] = process.argv.slice(2) as [string, StrategyName];
const { playRun } = (await import(pathToFileURL(join(shared, 'test/run.ts')).href)) as RunModule;

// The first time of each one is loading and compiling.
playRun(2, 1, strategy);
reference();
let known = Infinity,
  played = 0,
  ticks = 0;
for (let game = 0; game < GAMES; game++)
  for (let players = 1; players <= MAX_PLAYERS; players++) {
    const start = spent();
    reference();
    const between = spent();
    ticks += playRun(players, game * 7919 + 1, strategy).seconds * TICK_RATE;
    // The best one: during the others something was still being compiled.
    known = Math.min(known, between - start);
    played += spent() - between;
  }
console.log(`\ncost ${(played / ticks / known) * 10_000}`);
