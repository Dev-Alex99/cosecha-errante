import { describe, expect, it } from 'vitest';
import {
  Awakened,
  Btn,
  CORN_SHOT,
  Crop,
  EnemyKind,
  GameHost,
  NO_OWNER,
  Phase,
  SAP,
  Upgrade,
  runState,
  type PlayerInput,
  type RunState,
  type UpgradeId,
} from '../src/index.ts';

const { HardGrain, LongEmber, HeavyPulp } = Upgrade;
const ALL: readonly UpgradeId[] = [HardGrain, LongEmber, HeavyPulp];

/** A game that has started, with that many players and nobody to fight. */
function playing(players: number): GameHost {
  const host = new GameHost(1, () => 3);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'start' });
  host.world.enemies = [];
  return host;
}
/** That many awakened plants die. */
function kill(host: GameHost, plants: number, by = NO_OWNER): void {
  const w = host.world;
  for (let i = 0; i < plants; i++) {
    const plant = w.spawnEnemy(Awakened.Corn, 200, 0, true)!;
    w.hurtEnemy(plant, plant.hp, 0, 0, 0, by);
  }
}
const take = (host: GameHost, id: number, upgrade: UpgradeId): void => host.command(id, { t: 'upgrade', upgrade });
/** What everybody is told: only that reaches a client. */
const told = (host: GameHost): RunState => runState(host.world, 0);
const offers = (host: GameHost): UpgradeId[][] => told(host).players.map(({ offer }) => offer);
const taken = (host: GameHost): (readonly UpgradeId[])[] => told(host).players.map(({ upgrades }) => upgrades);

describe('the sap', () => {
  it('is one for each awakened plant that dies, whoever kills it, and of nothing else that dies', () => {
    const host = playing(2),
      w = host.world;
    kill(host, 1, 1);
    kill(host, 1);
    expect(told(host).sap).toBe(2);
    // A parasite and a nest.
    for (const kind of [EnemyKind.Tick, EnemyKind.Nest]) w.killEnemy(w.spawnEnemy(kind, 100, 0)!);
    expect(told(host).sap).toBe(2);
  });

  it.each([1, 4])('with %i players, opens a choice for each one with 2, with 5 and with 9 of the whole team', (n) => {
    const host = playing(n);
    const each = <T>(value: T): T[] => Array.from({ length: n }, () => value);
    const opens: number[] = [];
    for (let sap = 1; sap <= 12; sap++) {
      kill(host, 1);
      if (offers(host)[0].length === 0) continue;
      opens.push(sap);
      expect(offers(host)).toEqual(each(ALL.slice(opens.length - 1)));
      for (let id = 0; id < n; id++) take(host, id, ALL[opens.length - 1]);
    }
    expect(opens).toEqual([2, 5, 9]);
    expect(opens).toEqual(SAP.opens);
    expect([taken(host), offers(host)]).toEqual([each(ALL), each([])]);
  });

  it('starts from nothing in the next game, and so does what was taken', () => {
    const host = playing(1);
    kill(host, 5);
    take(host, 0, HeavyPulp);
    host.world.phase = Phase.Lost;
    host.command(0, { t: 'restart' });
    expect(told(host)).toMatchObject({ sap: 0, players: [{ upgrades: [], offer: [] }] });
  });
});

describe('an offer', () => {
  it('waits without changing, and the game goes on', () => {
    const host = playing(2);
    kill(host, 2);
    const before = offers(host);
    for (let t = 0; t < 300; t++) host.step();
    kill(host, 1);
    expect(host.world.tick).toBe(300);
    expect(offers(host)).toEqual(before);
    take(host, 0, LongEmber);
    expect(offers(host)).toEqual([[], ALL]);
  });

  it('that nobody answered does not lose the next one: they come one after another, without what was just taken', () => {
    const host = playing(1);
    kill(host, 5);
    expect(offers(host)).toEqual([ALL]);
    take(host, 0, LongEmber);
    expect(offers(host)).toEqual([[HardGrain, HeavyPulp]]);
    take(host, 0, HeavyPulp);
    expect([taken(host), offers(host)]).toEqual([[[LongEmber, HeavyPulp]], [[]]]);
    kill(host, 4);
    expect(offers(host)).toEqual([[HardGrain]]);
  });

  it('is only for what it says: not for what is not there, was already taken, or somebody without a seat asks for', () => {
    const host = playing(2);
    take(host, 0, HardGrain);
    kill(host, 5);
    for (const upgrade of [Upgrade.Trial, 254 as UpgradeId]) take(host, 0, upgrade);
    take(host, 3, HardGrain);
    expect(taken(host)).toEqual([[], []]);
    take(host, 0, HardGrain);
    take(host, 0, HardGrain);
    expect([taken(host), offers(host)]).toEqual([
      [[HardGrain], []],
      [[LongEmber, HeavyPulp], ALL],
    ]);
  });

  it('reaches whoever comes in halfway as many times as the team has opened', () => {
    const host = playing(1);
    kill(host, 5);
    const id = host.join()!;
    for (const upgrade of [HeavyPulp, HardGrain, LongEmber]) take(host, id, upgrade);
    expect(taken(host)).toEqual([[], [HeavyPulp, HardGrain]]);
  });

  it('is still there for whoever loses the connection, with what they took and what was opened meanwhile', () => {
    const host = playing(2);
    kill(host, 2);
    take(host, 1, LongEmber);
    host.setAbsent(1, true);
    kill(host, 3);
    host.setAbsent(1, false);
    host.reconnect(1);
    expect(host.step()!.get(1)!.run!.players[1]).toEqual({
      id: 1,
      upgrades: [LongEmber],
      offer: [HardGrain, HeavyPulp],
      kills: null,
    });
  });

  it('goes on with the body of whoever leaves, for the one who comes in: also with what was opened meanwhile', () => {
    const host = playing(2);
    kill(host, 2);
    take(host, 1, LongEmber);
    host.leave(1);
    kill(host, 3);
    expect(host.join()).toBe(1);
    expect([taken(host), offers(host)]).toEqual([
      [[], [LongEmber]],
      [ALL, [HardGrain, HeavyPulp]],
    ]);
  });
});

describe('an upgrade of a weapon', () => {
  /** Life that a unit of that crop takes from an enemy with a lot of it, right in front of the player. */
  function harm(crop: number, kind: EnemyKind, ahead: number, ...upgrades: UpgradeId[]): number {
    const host = playing(1),
      w = host.world;
    kill(host, 9);
    w.pickups = [];
    for (const upgrade of upgrades) take(host, 0, upgrade);
    w.stock.fill(1);
    Object.assign(w.players.get(0)!.mover, { x: -100, y: 60 });
    const enemy = Object.assign(w.spawnEnemy(kind, -100 + ahead, 60)!, { hp: 900, maxHp: 900 });
    const input: PlayerInput = { seq: 1, mx: 0, my: 0, ax: 0, ay: 60, buttons: Btn.Use, crop };
    host.input(0, input);
    for (let t = 0; t < 120; t++) {
      // It does not fight: it stays where it is.
      Object.assign(enemy, { x: -100 + ahead, y: 60, kx: 0, ky: 0 });
      host.step();
    }
    return Math.round(900 - enemy.hp);
  }

  it('takes corn through the first enemy, whom it does not hurt more, and never into a nest', () => {
    for (const upgrades of [[], [HardGrain]]) expect(harm(Crop.Corn, EnemyKind.Nest, 24, ...upgrades)).toBe(0);
    const [plain, hard] = [[], [HardGrain]].map((upgrades) => harm(Crop.Corn, EnemyKind.Tick, 24, ...upgrades));
    expect([plain % CORN_SHOT.damage, hard]).toEqual([0, plain]);
  });

  it('makes chilli burn for one second more', () => {
    const [plain, long] = [[], [LongEmber]].map((upgrades) => harm(Crop.Chili, EnemyKind.Tick, 40, ...upgrades));
    expect(long).toBeGreaterThan(plain);
  });
});
