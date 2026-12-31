import { describe, expect, it } from 'vitest';
import {
  Awakened,
  Btn,
  CORN_SHOT,
  Crop,
  EnemyKind,
  GameHost,
  NO_OWNER,
  OFFERED,
  Phase,
  SAP,
  UPGRADES,
  Upgrade,
  World,
  runState,
  type PlayerInput,
  type RunState,
  type UpgradeId,
} from '../src/index.ts';
import { gainSap } from '../src/systems/sap.ts';

/** Those that need nothing of the village. */
const USUAL = OFFERED.filter((id) => UPGRADES[id].crafted === undefined);
const { HardGrain, LongEmber } = Upgrade;
/** Something else than what is on offer: nobody can take it now. */
const notIn = (offer: readonly UpgradeId[]): UpgradeId => OFFERED.find((id) => !offer.includes(id))!;
const families = (offer: readonly UpgradeId[]): string[] => offer.map((id) => UPGRADES[id].family);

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
      for (const [id, offer] of offers(host).entries()) take(host, id, offer[0]);
    }
    expect(opens).toEqual([2, 5, 9]);
    expect(opens).toEqual(SAP.opens);
    expect([taken(host).map(({ length }) => length), offers(host)]).toEqual([each(3), each([])]);
  });

  it('starts from nothing in the next game, and so does what was taken', () => {
    const host = playing(1);
    kill(host, 5);
    take(host, 0, offers(host)[0][0]);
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
    take(host, 0, before[0][1]);
    expect(offers(host)).toEqual([[], before[1]]);
  });

  it('that nobody answered does not lose the next one: they come one after another, without what was just taken', () => {
    const host = playing(1);
    kill(host, 5);
    const [[first]] = offers(host);
    take(host, 0, first);
    const [[second, ...rest]] = offers(host);
    expect([second, ...rest]).toHaveLength(SAP.choices);
    expect([second, ...rest]).not.toContain(first);
    take(host, 0, second);
    expect([taken(host), offers(host)]).toEqual([[[first, second]], [[]]]);
    kill(host, 4);
    expect(offers(host)[0]).toHaveLength(SAP.choices);
  });

  it('is only for what it says: not for what is not there, was already taken, or somebody without a seat asks for', () => {
    const host = playing(2);
    take(host, 0, HardGrain);
    kill(host, 5);
    const [mine, theirs] = offers(host);
    for (const upgrade of [Upgrade.Trial, 254 as UpgradeId, notIn(mine)]) take(host, 0, upgrade);
    take(host, 3, mine[0]);
    expect(taken(host)).toEqual([[], []]);
    take(host, 0, mine[0]);
    take(host, 0, mine[0]);
    expect([taken(host), offers(host)[1]]).toEqual([[[mine[0]], []], theirs]);
    expect(offers(host)[0]).not.toContain(mine[0]);
  });

  it('reaches whoever comes in halfway as many times as the team has opened', () => {
    const host = playing(1);
    kill(host, 5);
    const id = host.join()!;
    for (let i = 0; i < 3; i++) take(host, id, offers(host)[id][0]);
    expect([taken(host).map(({ length }) => length), offers(host)[id]]).toEqual([[0, 2], []]);
  });

  it('is still there for whoever loses the connection, with what they took and what was opened meanwhile', () => {
    const host = playing(2);
    kill(host, 2);
    const [, [first]] = offers(host);
    take(host, 1, first);
    host.setAbsent(1, true);
    kill(host, 3);
    host.setAbsent(1, false);
    host.reconnect(1);
    const { upgrades, offer } = host.step()!.get(1)!.run!.players[1];
    expect(upgrades).toEqual([first]);
    expect(offer).toEqual(offers(host)[1]);
    expect(offer).toHaveLength(SAP.choices);
  });

  it('goes on with the body of whoever leaves, for the one who comes in: also with what was opened meanwhile', () => {
    const host = playing(2);
    kill(host, 2);
    const [, [first]] = offers(host);
    take(host, 1, first);
    host.leave(1);
    kill(host, 3);
    expect(host.join(1)).toBe(1);
    expect(taken(host)).toEqual([[], [first]]);
    expect(offers(host).map(({ length }) => length)).toEqual([SAP.choices, SAP.choices]);
    expect(offers(host)[1]).not.toContain(first);
  });

  it('has three different ones that the player does not have, of the farm and of the weapons while there are any', () => {
    const seen = new Set<UpgradeId>();
    for (let seed = 1; seed <= 60; seed++) {
      const w = new World(seed),
        p = w.addPlayer(0);
      // Those of a crop are only for whoever carries it.
      if (seed % 4 > 1) w.setSeeds([Crop.Corn, Crop.Chili, Crop.Onion]);
      w.start();
      // One of each, or as many as they can of the same family, which may run out.
      const [prefers, other] = seed % 2 ? ['farm', 'weapon'] : ['weapon', 'farm'];
      for (const [turn, amount] of SAP.opens.entries()) {
        while (w.sap < amount) gainSap(w);
        const { offer, upgrades } = p,
          free = USUAL.filter((id) => !upgrades.includes(id));
        expect([offer.length, new Set(offer).size]).toEqual([SAP.choices, SAP.choices]);
        expect(free).toEqual(expect.arrayContaining(offer));
        expect(new Set(families(offer))).toEqual(new Set(families(free)));
        for (const id of offer) seen.add(id);
        const wanted = seed % 3 || turn % 2 ? prefers : other;
        w.takeUpgrade(0, offer.find((id) => UPGRADES[id].family === wanted) ?? offer[0]);
      }
    }
    expect(seen.size).toBe(USUAL.length);
  });
});

describe('an upgrade of a weapon', () => {
  /** Life that a unit of that crop takes from an enemy with a lot of it, right in front of the player. */
  function harm(crop: number, kind: EnemyKind, ahead: number, ...upgrades: UpgradeId[]): number {
    const host = playing(1),
      w = host.world;
    kill(host, 9);
    w.pickups = [];
    w.players.get(0)!.upgrades = upgrades;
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
