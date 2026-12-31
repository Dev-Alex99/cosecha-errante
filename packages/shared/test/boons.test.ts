import { describe, expect, it } from 'vitest';
import {
  BARN,
  BARN_MOST,
  BEAST,
  BED_PLOTS,
  BOON,
  Boon,
  Btn,
  COMPOST_GROWTH,
  CROPS,
  Crop,
  EnemyKind,
  GameHost,
  LANTERNS,
  NIGHT_TICKS,
  PLOTS,
  Phase,
  Stage,
  Upgrade,
  computeShell,
  decodeSnapshot,
  runState,
  type BoonId,
  type RunState,
  type Snapshot,
} from '../src/index.ts';

const { ExtraBed, DeepBarn, LiveLanterns, StrongRoots, Compost, Well } = Boon;
const ALL = Object.values(Boon);

/** A game that has started, with that many players and nobody to fight. */
function playing(players: number, seed = 3): GameHost {
  const host = new GameHost(1, () => seed);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'start' });
  host.step();
  host.world.enemies = [];
  return host;
}
/** The night ends in the next tick. */
function outlive(host: GameHost): void {
  Object.assign(host.world, { night: true, clock: NIGHT_TICKS - 1, food: 60, enemies: [] });
  host.step();
  host.world.enemies = [];
}
const vote = (host: GameHost, id: number, boon: BoonId): void => host.command(id, { t: 'boon', boon });
/** What everybody is told: only that reaches a client. */
const told = (host: GameHost): RunState => runState(host.world, 0);
/** Until the time to choose is over. */
function wait(host: GameHost): void {
  while (host.world.clock < BOON.open) host.step();
}
/** The game with those already chosen, whatever was on offer. */
function having(players: number, ...boons: BoonId[]): GameHost {
  const host = playing(players);
  for (const boon of boons) {
    host.world.choice = [boon];
    host.step();
    for (let id = 0; id < players; id++) vote(host, id, boon);
    host.step();
  }
  expect(told(host).boons).toEqual(boons);
  return host;
}

describe('what the team can choose', () => {
  it('comes at each dawn, not before, and is three different ones', () => {
    const host = playing(2);
    expect([told(host).choice, told(host).boons]).toEqual([[], []]);
    outlive(host);
    expect(told(host).choice).toHaveLength(BOON.choices);
    expect(new Set(told(host).choice).size).toBe(BOON.choices);
    wait(host);
    expect(told(host).choice).toEqual([]);
    outlive(host);
    expect(told(host).choice).toHaveLength(BOON.choices);
  });

  it('always has a bigger store until the team takes it, and the rest take turns', () => {
    const seen = new Set<BoonId>();
    for (let seed = 1; seed <= 40; seed++) {
      const host = playing(1, seed);
      outlive(host);
      expect(told(host).choice).toContain(DeepBarn);
      for (const id of told(host).choice) seen.add(id);
    }
    expect([...seen].toSorted((a, b) => a - b)).toEqual(ALL);
  });

  it('once it has one, a bigger store is one more of them: some days it does not come', () => {
    const comes = Array.from({ length: 40 }, (_, seed) => {
      const host = playing(1, seed + 1);
      host.world.boons = [DeepBarn];
      outlive(host);
      return told(host).choice.includes(DeepBarn);
    });
    expect(new Set(comes)).toEqual(new Set([true, false]));
  });

  it('does not come again once taken, but for the store, which does while it can grow', () => {
    for (const boon of ALL) {
      const again = new Set<BoonId>();
      for (let seed = 1; seed <= 25; seed++) {
        const host = playing(1, seed);
        host.world.boons = [boon];
        outlive(host);
        for (const id of told(host).choice) again.add(id);
      }
      expect(again.has(boon)).toBe(boon === DeepBarn);
    }
    const host = playing(1);
    host.world.boons = [DeepBarn, DeepBarn, DeepBarn];
    expect(host.world.room()).toBe(BARN_MOST - host.world.stock.reduce((a, b) => a + b));
    outlive(host);
    expect(told(host).choice).not.toContain(DeepBarn);
  });

  it('is only what is left when there are fewer than three', () => {
    const host = playing(1);
    host.world.boons = [DeepBarn, DeepBarn, DeepBarn, ExtraBed, LiveLanterns, StrongRoots, Well];
    outlive(host);
    expect(told(host).choice).toEqual([Compost]);
    host.step();
    host.world.boons = [...told(host).boons, Compost];
    wait(host);
    outlive(host);
    expect(told(host).choice).toEqual([]);
  });

  it('starts from nothing in the next game', () => {
    const host = having(1, DeepBarn);
    outlive(host);
    host.world.phase = Phase.Lost;
    host.command(0, { t: 'restart' });
    expect(told(host)).toMatchObject({ boons: [], choice: [], players: [{ vote: null }] });
    expect(host.world.shell().barn).toBe(BARN);
  });
});

describe('who decides', () => {
  /** With three on offer, and what each one says. Null, nothing. */
  function dawn(...votes: (0 | 1 | 2 | null)[]): { host: GameHost; choice: BoonId[] } {
    const host = playing(votes.length);
    outlive(host);
    const { choice } = told(host);
    votes.forEach((which, id) => which !== null && vote(host, id, choice[which]));
    host.step();
    return { host, choice };
  }

  it('whoever plays alone, at once', () => {
    const { host, choice } = dawn(1);
    expect(told(host)).toMatchObject({ boons: [choice[1]], choice: [], players: [{ vote: null }] });
  });

  it('the majority, once everybody has said one', () => {
    const { host, choice } = dawn(2, 0, 2);
    expect(told(host)).toMatchObject({ boons: [choice[2]], luck: false });
  });

  it('nobody has to wait for the slow ones longer than what there is, and the game goes on meanwhile', () => {
    const { host, choice } = dawn(1, null, 1, 0);
    expect(told(host)).toMatchObject({ boons: [], choice });
    expect(told(host).players.map((p) => p.vote)).toEqual([choice[1], null, choice[1], choice[0]]);
    while (host.world.clock < BOON.open - 1) host.step();
    expect(told(host).boons).toEqual([]);
    host.step();
    expect(told(host)).toMatchObject({ boons: [choice[1]], choice: [] });
  });

  it('chance, among those with as many: not always the same one, and never one that lost', () => {
    const winners = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const host = playing(4, seed);
      outlive(host);
      const { choice } = told(host);
      [0, 2, 2, 0].forEach((which, id) => vote(host, id, choice[which]));
      host.step();
      // Whoever asked for the other one is told why.
      expect(told(host).luck).toBe(true);
      winners.add(choice.indexOf(told(host).boons[0]));
    }
    expect([...winners].toSorted((a, b) => a - b)).toEqual([0, 2]);
  });

  it('chance too when nobody says any: a night that is over always gives something', () => {
    const winners = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const host = playing(2, seed);
      outlive(host);
      const { choice } = told(host);
      wait(host);
      expect(told(host).boons).toHaveLength(1);
      winners.add(choice.indexOf(told(host).boons[0]));
    }
    expect([...winners].toSorted((a, b) => a - b)).toEqual([0, 1, 2]);
  });

  it('whoever changes their mind while it is open: only the last one counts', () => {
    const host = playing(2);
    outlive(host);
    const { choice } = told(host);
    for (const which of [0, 1]) vote(host, 0, choice[which]);
    vote(host, 1, choice[1]);
    host.step();
    expect(told(host).boons).toEqual([choice[1]]);
  });

  it('whoever lost the connection neither counts nor keeps the rest waiting', () => {
    const { host, choice } = dawn(0, 0, 1, null);
    host.setAbsent(3, true);
    host.setAbsent(0, true);
    host.setAbsent(1, true);
    host.step();
    expect(told(host).boons).toEqual([choice[1]]);
  });

  it('and does again if they are back in time', () => {
    const { host, choice } = dawn(0, 0, 1, null);
    const said = (): (BoonId | null)[] => told(host).players.map((p) => p.vote);
    host.setAbsent(1, true);
    host.step();
    // Nobody counts on what does not count.
    expect(said()).toEqual([choice[0], null, choice[1], null]);
    host.setAbsent(1, false);
    expect(said()).toEqual([choice[0], choice[0], choice[1], null]);
    vote(host, 3, choice[1]);
    vote(host, 2, choice[0]);
    host.step();
    expect(told(host).boons).toEqual([choice[0]]);
  });

  it('whoever comes in while it is open too, and does not inherit what the one who left said', () => {
    const { host, choice } = dawn(0, 1, null);
    host.leave(1);
    host.join();
    expect(told(host).players.find(({ id }) => id === 1)!.vote).toBeNull();
    vote(host, 1, choice[2]);
    vote(host, 2, choice[2]);
    host.step();
    expect(told(host).boons).toEqual([choice[2]]);
  });

  it('not whoever leaves: the rest choose without them', () => {
    const { host, choice } = dawn(0, 0, 1, null);
    for (const id of [0, 1, 3]) host.leave(id);
    host.step();
    expect(told(host).boons).toEqual([choice[1]]);
  });

  it('nobody out of time, without a seat, or for something that is not there', () => {
    const { host, choice } = dawn(0, null);
    const other = ALL.find((id) => !choice.includes(id))!;
    for (const boon of [other, 200 as BoonId]) vote(host, 1, boon);
    vote(host, 3, choice[1]);
    host.step();
    expect(told(host)).toMatchObject({ boons: [], choice });
    expect(told(host).players.map((p) => p.vote)).toEqual([choice[0], null]);
    wait(host);
    const { boons } = told(host);
    expect(boons).toEqual([choice[0]]);
    vote(host, 1, choice[1]);
    host.step();
    expect(told(host)).toMatchObject({ boons, players: [{ vote: null }, { vote: null }] });
  });

  it('is not the last thing they said the day before', () => {
    const { host } = dawn(0, null);
    wait(host);
    outlive(host);
    expect(told(host).players.map((p) => p.vote)).toEqual([null, null]);
  });

  it('has nothing to do with the sap: each one keeps what they take there', () => {
    const { host, choice } = dawn(1, null);
    host.world.players.get(0)!.offer = [Upgrade.BigRation];
    host.command(0, { t: 'upgrade', upgrade: Upgrade.BigRation });
    vote(host, 1, choice[1]);
    host.step();
    expect(told(host)).toMatchObject({ boons: [choice[1]], players: [{ upgrades: [Upgrade.BigRation] }, {}] });
  });
});

/** What the client of that seat sees. */
const seen = (host: GameHost, id = 0): Snapshot => decodeSnapshot(host.step()!.get(id)!.snapshot);
/** On a plot, and presses the key once. */
function work(host: GameHost, id: number, plot: number, crop: number = Crop.Corn): void {
  const { x, y } = PLOTS[plot];
  Object.assign(host.world.players.get(id)!.mover, { x, y });
  host.world.players.get(id)!.interactCd = 0;
  host.input(id, { seq: host.world.tick + 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop });
  host.step();
}

describe('a deeper barn', () => {
  it('fits two units more each time, up to sixteen', () => {
    const barns = [0, 1, 2, 3, 4, 9].map((times) => computeShell(Array.from({ length: times }, () => DeepBarn)).barn);
    expect(barns).toEqual([10, 12, 14, 16, 16, 16]);
    expect([BARN, BARN_MOST]).toEqual([10, 16]);
  });

  it('takes the units of a harvest and those on the ground that did not fit before', () => {
    for (const [boons, kept] of [
      [[], 0],
      [[DeepBarn], 2],
    ] as [BoonId[], number][]) {
      const host = having(1, ...boons),
        w = host.world;
      w.stock = [BARN, 0, 0];
      w.plots[0] = { stage: Stage.Ripe, crop: Crop.Corn, t: 0, patience: 1, compost: false };
      work(host, 0, 0);
      expect(w.stock[Crop.Corn]).toBe(BARN + kept);
      expect(w.pickups).toHaveLength(CROPS[Crop.Corn].yield - kept);
      w.stock = [BARN, 0, 0];
      for (let t = 0; t < 60; t++) host.step();
      expect(w.stock[Crop.Corn]).toBe(BARN + Math.min(kept, CROPS[Crop.Corn].yield - kept));
    }
  });
});

describe('an extra bed', () => {
  it.each([1, 2, 3, 4])('with %i players, is one more than they brought, and it can be planted', (players) => {
    const before = playing(players).world.plots.length;
    const host = having(players, ExtraBed);
    const { plots } = seen(host);
    expect(plots).toHaveLength(before + BED_PLOTS);
    expect(plots.length).toBeLessThanOrEqual(PLOTS.length);
    work(host, 0, plots.length - 1, Crop.Chili);
    expect(host.world.plots.at(-1)).toMatchObject({ stage: Stage.Dry, crop: Crop.Chili });
  });

  it('whoever comes later still brings theirs, and what was growing goes on', () => {
    const host = having(1, ExtraBed);
    work(host, 0, 13);
    host.join();
    host.step();
    expect(host.world.plots).toHaveLength(18);
    expect(host.world.plots[13].stage).toBe(Stage.Dry);
  });

  it('is one more too when the team was bigger before, and nobody opens a second one by coming and going', () => {
    const host = playing(2);
    host.step();
    host.leave(1);
    host.step();
    host.world.choice = [ExtraBed];
    vote(host, 0, ExtraBed);
    host.step();
    expect(host.world.plots).toHaveLength(18);
    host.join();
    host.step();
    expect(host.world.plots).toHaveLength(18);
  });
});

describe('lanterns that are alive', () => {
  /** How far an enemy goes from there in so many ticks. */
  function goes(kind: EnemyKind, from: { x: number; y: number }, ticks: number, ...boons: BoonId[]): number {
    const w = having(1, ...boons).world;
    Object.assign(w.players.get(0)!.mover, { x: -290, y: 0 });
    const e = w.spawnEnemy(kind, from.x, from.y)!;
    for (let t = 0; t < ticks; t++) w.step();
    return Math.hypot(e.x - from.x, e.y - from.y);
  }
  const near = LANTERNS[2],
    // The heart: as far from all of them as it can be.
    far = { x: 0, y: -60 };

  it('light 60 units around, and not one step more', () => {
    // Between the lantern and the heart, with no other one near.
    const slowed = (away: number): number => {
      const from = { x: LANTERNS[4].x, y: LANTERNS[4].y - away };
      return goes(EnemyKind.Tick, from, 1, LiveLanterns) / goes(EnemyKind.Tick, from, 1);
    };
    expect(slowed(59)).toBeCloseTo(1 - computeShell([LiveLanterns]).dazzle);
    expect(slowed(61)).toBe(1);
  });

  it.each([EnemyKind.Tick, EnemyKind.Locust, EnemyKind.Wasp])('slow parasite %i down next to one', (kind) => {
    expect(goes(kind, near, 20, LiveLanterns) / goes(kind, near, 20)).toBeCloseTo(
      1 - computeShell([LiveLanterns]).dazzle,
      1,
    );
  });

  it('and nobody else: neither far away nor an awakened plant', () => {
    expect(goes(EnemyKind.Tick, far, 20, LiveLanterns)).toBe(goes(EnemyKind.Tick, far, 20));
    expect(goes(EnemyKind.Corn, near, 20, LiveLanterns)).toBe(goes(EnemyKind.Corn, near, 20));
  });
});

describe('strong roots', () => {
  it('take a part of each bite at the heart, and of nothing else', () => {
    const [plain, strong] = [[], [StrongRoots]].map((boons: BoonId[]) => {
      const w = having(1, ...boons).world;
      Object.assign(w.players.get(0)!.mover, { x: -290, y: 0 });
      w.beastHp = BEAST.hp;
      w.food = 60;
      w.spawnEnemy(EnemyKind.Tick, 20, 0);
      for (let t = 0; t < 90 && w.beastHp === BEAST.hp; t++) w.step();
      const bitten = BEAST.hp - w.beastHp;
      Object.assign(w, { enemies: [], beastHp: BEAST.hp, food: 0 });
      w.step();
      return [bitten, BEAST.hp - w.beastHp];
    });
    expect(plain[0]).toBeGreaterThan(0);
    expect(strong[0]).toBeCloseTo(plain[0] * (1 - computeShell([StrongRoots]).bark));
    expect(strong[1]).toBe(plain[1]);
  });
});

describe('compost', () => {
  const { compost: doses } = computeShell([Compost]);

  it('is for the first plants of each day, whoever plants them, and everybody sees which ones', () => {
    const host = having(2, Compost);
    for (let plot = 0; plot <= doses; plot++) work(host, plot % 2, plot);
    const has = (): number[] => seen(host).plots.flatMap(({ compost }, i) => (compost ? [i] : []));
    expect(has()).toEqual(Array.from({ length: doses }, (_, i) => i));
    host.world.choice = [];
    outlive(host);
    work(host, 0, 8);
    expect(has()).toContain(8);
  });

  it('what nobody has used by the next dawn is lost, not kept for that day', () => {
    const host = having(2, Compost);
    work(host, 0, 0);
    expect(host.world.compost).toBe(doses - 1);
    outlive(host);
    expect(host.world.compost).toBe(doses);
  });

  it('makes them grow faster, and nothing is left of it once they are ripe or gone', () => {
    const host = having(1, Compost);
    const w = host.world;
    work(host, 0, 0);
    Object.assign(w, { compost: 0, food: 30, content: false });
    work(host, 0, 3);
    for (const plot of [0, 3]) work(host, 0, plot);
    Object.assign(w.plots[0], { t: 0 });
    Object.assign(w.plots[3], { t: 0 });
    for (let t = 0; t < 30; t++) host.step();
    expect(w.plots[0].t / w.plots[3].t).toBeCloseTo(COMPOST_GROWTH);
    w.plots[0].t = CROPS[Crop.Corn].grow;
    const { stage, compost, progress } = seen(host).plots[0];
    expect([stage, compost, progress]).toEqual([Stage.Ripe, false, 0]);
    // It stays ripe for as long as any other.
    w.plots[3] = { ...w.plots[0], compost: false };
    host.step();
    expect(w.plots[0].t).toBe(w.plots[3].t);
  });

  it('is there from the day in which it is chosen, and nobody has any without it', () => {
    expect(having(1, Compost).world.compost).toBe(doses);
    const host = playing(1);
    work(host, 0, 0);
    expect(seen(host).plots[0].compost).toBe(false);
  });
});

describe('a well', () => {
  /** The stages of the first two beds after watering that plot, with everything dry but one. */
  function water(plot: number, ...boons: BoonId[]): number[] {
    const host = having(1, ...boons),
      w = host.world;
    for (let i = 0; i < 6; i++) Object.assign(w.plots[i], { stage: Stage.Dry, crop: i % 3, t: 500 });
    Object.assign(w.plots[4], { stage: Stage.Ripe, t: 0 });
    w.players.get(0)!.upgrades = [Upgrade.Patience];
    work(host, 0, plot);
    const grown = w.plots.slice(0, 6).filter(({ stage }) => stage === Stage.Growing);
    // The time that it was dry does not count for growing.
    expect(Math.max(...grown.map(({ t }) => t))).toBeLessThan(100);
    // What it reaches is as patient as what its player waters.
    expect(new Set(grown.map(({ patience }) => patience))).toEqual(new Set([w.statsOf(0).patience]));
    expect(w.plots.slice(0, 6).map(({ crop }) => crop)).toEqual([0, 1, 2, 0, 1, 2]);
    return w.plots.slice(0, 6).map(({ stage }) => stage);
  }
  const { Dry, Growing, Ripe } = Stage;

  it('waters the dry ones next to it, in its bed: neither those of another nor what already grows', () => {
    expect(water(1)).toEqual([Dry, Growing, Dry, Dry, Ripe, Dry]);
    expect(water(1, Well)).toEqual([Growing, Growing, Growing, Dry, Ripe, Dry]);
    expect(water(2, Well)).toEqual([Dry, Growing, Growing, Dry, Ripe, Dry]);
    expect(water(3, Well)).toEqual([Dry, Dry, Dry, Growing, Ripe, Dry]);
  });
});
