// Plays, sends and replays a game where the clock and unseeded randomness throw. The lint already bans them by name;
// this also catches an alias, a computed name or a dependency. recording.test.ts runs it.
const forbid = (what: string): (() => never) => {
  return () => {
    throw new Error(`the simulation used ${what}`);
  };
};

const trap = (what: string): object =>
  new Proxy(function () {}, { get: forbid(what), apply: forbid(what), construct: forbid(what) });

Math.random = forbid('Math.random');
Object.assign(globalThis, { Date: trap('Date') });
for (const name of ['performance', 'crypto'])
  Object.defineProperty(globalThis, name, { value: trap(name), configurable: true });

// After sealing, so that a module cannot keep the real ones while it loads.
const { recordGame } = await import('./games.ts');
const { Replay } = await import('../src/index.ts');
const { StateHash } = await import('../src/hash.ts');

const live = new StateHash();
const recording = recordGame({ style: 'chaos', players: 2, seed: 2, restarted: true }, (w) => live.add(w));
const game = new Replay(recording);
const again = new StateHash();
while (game.next()) again.add(game.world);
process.stdout.write(`${live.toString()} ${again.toString()}\n`);
export {};
