import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  RecordedHost,
  Phase,
  RECORDING_LIMIT,
  RecordedWorld,
  Replay,
  Upgrade,
  World,
  sec,
  type PlayerInput,
  type Recording,
} from '../src/index.ts';
import { StateHash } from '../src/hash.ts';
import { recordGame, type Style } from './games.ts';

type Method<T> = { [K in keyof T]: T[K] extends (...args: never[]) => unknown ? K : never }[keyof T];

/**
 * Every public method of World, and whether a game calls it to change the world. If you add one and it does, record it
 * (CALLS and RecordedWorld in recording.ts); the others only read, or are what happens inside those calls.
 */
const CHANGES_THE_GAME: Record<Method<World>, boolean> = {
  step: true,
  addPlayer: true,
  removePlayer: true,
  start: true,
  applyInput: true,
  setAbsent: true,
  takeUpgrade: true,
  setDifficulty: true,
  setRoute: true,
  setSeeds: true,
  setGuest: true,
  setHat: true,
  vote: true,
  pointTo: true,
  setVillage: true,
  setJourney: true,
  isResumed: false,
  travellers: false,
  setReady: true,
  chronicle: false,
  tale: false,
  activePlayers: false,
  room: false,
  walkSpeed: false,
  spawnEnemy: false,
  hurtEnemy: false,
  trample: false,
  scald: false,
  targets: false,
  hurtPlayer: false,
  hurtBeast: false,
  nearestPlayer: false,
  defOf: false,
  statsOf: false,
  shell: false,
  shoot: false,
  launch: false,
  begin: false,
  emit: false,
  killEnemy: false,
  hatch: false,
  dropPickup: false,
  newId: false,
  random: false,
  edge: false,
};

const input = (o: Partial<PlayerInput> = {}): PlayerInput => ({
  seq: 1,
  mx: 0,
  my: 0,
  ax: 0,
  ay: 0,
  buttons: 0,
  crop: 0,
  ...o,
});

/** Replays the whole game. `each` runs after every tick. */
function replay(recording: Recording, each: (w: World) => void = () => {}): World {
  const game = new Replay(recording);
  while (game.next()) each(game.world);
  return game.world;
}

describe('a recorded game', () => {
  it('has every call that changes the world', () => {
    const recorded = (name: string): boolean => Object.hasOwn(RecordedWorld.prototype, name);
    for (const [name, changes] of Object.entries(CHANGES_THE_GAME))
      expect([name, recorded(name)]).toEqual([name, changes]);
  });

  it.each<[Style, number, number, boolean]>([
    ['team', 1, 5, false],
    ['team', 1, 2, false],
    ['team', 2, 2, false],
    ['team', 4, 2, false],
    ['hungry', 3, 1, false],
    ['crowd', 4, 6, false],
    ['chaos', 3, 3, false],
    ['chaos', 2, 1, true],
    ['away', 1, 1, false],
    ['away', 3, 3, false],
    ['away', 4, 2, true],
    ['team', 2, 3, false],
  ])(
    'replays the same state after every tick: %s, players %i, seed %i, restarted %s',
    (style, players, seed, restarted) => {
      const live = new StateHash();
      const recording = recordGame({ style, players, seed, restarted }, (world) => live.add(world));
      const again = new StateHash();
      const w = replay(recording, (world) => again.add(world));
      expect(again.toString()).toBe(live.toString());
      expect([Phase.Won, Phase.Lost]).toContain(w.phase);
    },
  );

  it('keeps every value an input can have', () => {
    const seen: PlayerInput[] = [];
    const host = new RecordedHost(1, () => 1);
    host.join();
    const extremes = [
      input({ mx: -128, my: 127, ax: -32768, ay: 32767, buttons: 255, crop: 255 }),
      input({ mx: 127, my: -128, ax: 32767, ay: -32768 }),
      input({ ax: 32767 - 128, ay: -32768 + 127 }),
      input({ ax: 32767 - 128 - 129, ay: -32768 + 127 }),
      input({ ax: 32767 - 128 - 129, ay: -32768 + 127 }),
      input({ buttons: 4 }),
      input({ crop: 2 }),
    ];
    extremes.forEach((each, i) => {
      host.input(0, { ...each, seq: i + 1 });
      host.step();
    });
    const game = new Replay(host.recording!);
    const apply = game.world.applyInput.bind(game.world);
    game.world.applyInput = (id, each) => {
      seen.push(each);
      apply(id, each);
    };
    while (game.next());
    expect(seen).toEqual(extremes.map((each) => ({ ...each, seq: 0 })));
  });

  it('starts again after a restart, with the seats that are taken', () => {
    let seed = 10;
    const host = new RecordedHost(2, () => seed++);
    host.join();
    host.join();
    host.command(0, { t: 'start' });
    host.world.beastHp = 0.01;
    host.world.food = 0;
    while (host.world.phase === Phase.Playing) host.step();
    host.leave(0);
    host.step();
    const { tick } = host.world;
    host.command(0, { t: 'restart' });
    for (let seq = 1; seq < 90; seq++) {
      host.input(1, input({ seq, mx: 100, ax: seq, buttons: 1 }));
      host.step();
    }
    const { recording } = host;
    expect(recording).toMatchObject({ seed: 11, tick, complete: true });
    const [live, again] = [new StateHash(), new StateHash()];
    host.world.events.length = 0;
    live.add(host.world);
    const w = replay(recording!);
    w.events.length = 0;
    again.add(w);
    expect(again.toString()).toBe(live.toString());
    expect([...w.players.keys()]).toEqual([1]);
  });

  it('has what the players ask for, with its value', () => {
    const host = new RecordedHost(1, () => 3);
    for (let i = 0; i < 3; i++) host.join();
    const offer = (w: World): void => {
      for (const p of w.players.values()) p.offer = [Upgrade.Trial];
    };
    const asked = 5;
    while (host.world.tick < asked) host.step();
    // The game offers nothing yet, so the recording has no trace of the offer, only of the answer.
    offer(host.world);
    host.command(2, { t: 'upgrade', upgrade: Upgrade.Trial });
    host.command(1, { t: 'start' });
    for (let seq = 1; seq < 60; seq++) {
      host.input(2, input({ seq, mx: 100, buttons: 1 }));
      host.step();
    }
    const live = new StateHash();
    live.add(host.world);
    const w = replay(host.recording!, (world) => {
      if (world.tick === asked) offer(world);
    });
    w.events.length = 0;
    const again = new StateHash();
    again.add(w);
    expect([...w.players.values()].map((p) => p.upgrades)).toEqual([[], [], [Upgrade.Trial]]);
    expect(w.phase).toBe(Phase.Playing);
    expect(again.toString()).toBe(live.toString());
  });

  it('replays the failure of the game that threw', () => {
    const broken = vi.spyOn(World.prototype, 'walkSpeed').mockImplementation(function (this: World) {
      if (this.tick === 40) throw new Error('broken content');
      return 1;
    });
    try {
      const host = new RecordedHost(2, () => 3);
      host.join();
      host.command(0, { t: 'start' });
      expect(() => {
        for (;;) host.step();
      }).toThrow('broken content');
      const game = new Replay(host.recording!);
      expect(() => {
        while (game.next());
      }).toThrow('broken content');
      expect(game.world.tick).toBe(40);
    } finally {
      broken.mockRestore();
    }
  });

  it('uses bounded memory, says that the end is missing and still replays up to there', () => {
    const host = new RecordedHost(1, () => 3);
    for (let i = 0; i < 4; i++) host.join();
    // The worst case: every part of every input changes, all the time.
    for (let seq = 1; host.recording!.complete; seq += 100) {
      for (let k = 0; k < 100; k++) {
        const far = (seq + k) % 2 ? 9000 : -9000;
        const each = input({ seq: seq + k, mx: far / 90, my: -far / 90, ax: far, ay: far, crop: (seq + k) % 2 });
        for (let id = 0; id < 4; id++) host.input(id, each);
        host.step();
      }
      expect(host.recording!.calls.length).toBeLessThanOrEqual(RECORDING_LIMIT);
    }
    const { recording } = host;
    for (let i = 0; i < 100; i++) host.step();
    expect(host.recording).toEqual(recording);
    // Longer than any game can last: the food runs out, and then the beast.
    expect(replay(recording!).tick).toBeGreaterThan(sec(15 * 60));
  });

  it('is not replayed by a version that does not know its format, nor when it is damaged', () => {
    const recording = recordGame({ style: 'team', players: 1, seed: 5, restarted: false });
    expect(() => new Replay({ ...recording, format: 99 })).toThrow('format 99');
    expect(() => replay({ ...recording, calls: Uint8Array.of(127) })).toThrow('damaged');
  });

  it('is not offered when a tool changed the world for another one', () => {
    const host = new RecordedHost(1, () => 3);
    expect(host.recording).not.toBeNull();
    host.world = new World(3);
    expect(host.recording).toBeNull();
  });
});

it('a game never asks for the date nor for unseeded randomness', () => {
  // In a process of its own: the module must load without them too, and Vitest needs both.
  const script = fileURLToPath(new URL('sealed.ts', import.meta.url));
  const { status, stdout, stderr } = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  expect(stderr).toBe('');
  expect(status).toBe(0);
  const here = new StateHash();
  recordGame({ style: 'chaos', players: 2, seed: 2, restarted: true }, (w) => here.add(w));
  expect(stdout).toBe(`${here.toString()} ${here.toString()}\n`);
});
