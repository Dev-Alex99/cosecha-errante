import { describe, expect, it } from 'vitest';
import {
  ARENA_RX,
  BARN_MOST,
  BUILDINGS,
  Biome,
  Boon,
  Building,
  CROPS,
  Crop,
  DAY_TICKS,
  Difficulty,
  GameHost,
  Guest,
  Keeper,
  Leg,
  NIGHT_TICKS,
  PICKUP,
  PLAYER,
  PLOTS,
  Phase,
  RUINS,
  RecordedHost,
  Replay,
  SAP,
  SPOILS,
  STOP,
  STRETCHES,
  Stage,
  Upgrade,
  isVillage,
  journeyOf,
  mendVillage,
  readSaved,
  savedOf,
  sec,
  spoilAt,
  type Saved,
  type UpgradeId,
  type Village,
  type World,
  storeOf,
} from '../src/index.ts';
import { readState } from '../src/hash.ts';
import { canOffer, gainSap } from '../src/systems/sap.ts';
import { endStop } from './stop.ts';

const { Granary } = Building;
const having = (level: number, given: number[] = [], relic = false): Village => ({
  ...RUINS,
  works: { [Granary]: { level, given, relic } },
});

/** The second stretch of a game that has some of everything, with the beast beside the village. */
function atTheVillage(players = 2, seed = 7): GameHost {
  const host = new GameHost(1, () => seed);
  for (let i = 0; i < players; i++) host.join();
  host.command(0, { t: 'difficulty', difficulty: Difficulty.Hard });
  host.command(0, { t: 'start' });
  const w = host.world;
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [], food: 61.5, beastHp: 100 });
  Object.assign(w, { day: 3, stretch: 1, sap: SAP.opens[1] - 1, boons: [Boon.DeepBarn] });
  w.stock = storeOf(3, 0, 2);
  gainSap(w);
  host.step();
  Object.assign(w, { clock: STOP.arrives - 1, choice: [] });
  Object.assign(w.plots[2], { stage: Stage.Growing, crop: Crop.Chili, t: 40.5, compost: true, wild: false });
  host.step();
  const first = w.players.get(0)!;
  first.hp = 55;
  w.takeUpgrade(0, first.offer[0]);
  return host;
}
/** As it is after going through a file. */
const written = (saved: Saved): Saved => {
  const read = readSaved(JSON.parse(JSON.stringify(saved)));
  if (!read) throw new Error('it cannot be read');
  return read;
};
const back = (w: World, seats: number[] = [0]): GameHost => {
  const host = new GameHost(1, () => 99, written(savedOf(w)));
  for (const seat of seats) host.join(seat);
  return host;
};
/** What two games must have the same, wherever each player is. */
const shape = (w: World) => ({ ...journeyOf(w), village: w.village });

describe('a journey that waits at the village', () => {
  it('still has what a boss left, and nothing else of what was on the ground', () => {
    const { world: before } = atTheVillage();
    const here = { crop: Crop.Corn, x: 50, y: 40 };
    before.pickups = [
      { id: 900, ...here, lives: [700], stays: true },
      { id: 901, ...here, x: 90, lives: [700, 700], stays: false },
    ];
    const { world: after } = back(before);
    after.start();
    expect(after.pickups).toEqual([{ id: expect.any(Number), ...here, lives: [PICKUP.life], stays: true }]);
  });

  it('has it even if it was still in the air on the way down', () => {
    const { world: before } = atTheVillage();
    Object.assign(before, { leg: Leg.Descent, pickups: [], spoils: [{ x: 60, y: 0, yields: 1, left: 9 }] });
    const { world: after } = back(before);
    expect(after.spoils).toEqual([]);
    expect(after.pickups.map(({ crop, x, y }) => ({ crop, x, y }))).toEqual(
      before.seeds.map((crop, slot) => ({ crop, ...spoilAt({ x: 60, y: 0 }, slot) })),
    );
  });

  it('is read from a file that does not say it, and nobody writes in one more than a boss leaves', () => {
    const { world } = atTheVillage(),
      saved = JSON.parse(JSON.stringify(savedOf(world)));
    const read = (pickups: unknown) =>
      readSaved({ ...saved, journey: { ...saved.journey, pickups } })?.journey?.pickups;
    expect(read(undefined)).toEqual([]);
    const one = { crop: Crop.Corn, x: 50, y: 40 };
    expect(read(Array(60).fill(one))).toHaveLength(SPOILS.slots);
    // Another version may have had a larger shell, or the crops that this journey does not carry.
    const [far] = read([{ ...one, x: 5000 }])!;
    expect(far.x).toBeLessThan(ARENA_RX);
    expect(read([{ ...one, crop: Crop.Onion }])).toEqual([]);
    for (const wrong of ['corn', [3], [{ ...one, crop: 99 }], [{ ...one, y: null }]])
      expect(read(wrong)).toBeUndefined();
  });

  it('goes on another day as it was, with what each one has', () => {
    const { world: before } = atTheVillage();
    const host = back(before, [0, 1]);
    expect(host.world.isResumed()).toBe(true);
    expect(host.world).toMatchObject({ phase: Phase.Lobby, leg: Leg.Village, stretch: 1, seed: 7 });
    host.command(1, { t: 'start' });
    expect(host.world.phase).toBe(Phase.Playing);
    expect(shape(host.world)).toEqual(shape(before));
    expect(host.world.players.get(0)).toMatchObject({ hp: 55, upgrades: before.players.get(0)!.upgrades });
    expect(host.world.players.get(0)!.upgrades).toHaveLength(1);
    // Nobody is there, and the day ends when it was going to.
    expect(host.world.enemies).toEqual([]);
    const left = DAY_TICKS - before.clock;
    for (let i = 0; i < left; i++) host.step();
    expect(host.world).toMatchObject({ leg: Leg.Road, stretch: 2, day: before.day + 1 });
    expect(host.world.enemies.length).toBeGreaterThan(0);
  });

  it('each one goes on as whoever they were, and those of before there was an inn, as always', () => {
    const { world: before } = atTheVillage();
    before.players.get(1)!.guest = Guest.Singer;
    const { world } = back(before, [0, 1]);
    for (const id of [0, 1]) world.setGuest(id, Guest.Muleteer);
    expect([...world.players.values()].map(({ guest }) => guest)).toEqual([Guest.Usual, Guest.Singer]);
    const old = JSON.parse(JSON.stringify(savedOf(before))) as {
      journey: { players: { guest?: number }[]; past: { days: { falls?: number }[] } };
    };
    for (const one of old.journey.players) delete one.guest;
    for (const day of old.journey.past.days) delete day.falls;
    const { journey } = readSaved(old)!;
    expect(journey!.players.map(({ guest }) => guest)).toEqual([Guest.Usual, Guest.Usual]);
    expect(journey!.past.days.length).toBeGreaterThan(0);
    expect(journey!.past.days.some((day) => 'falls' in day)).toBe(false);
  });

  it('goes through the same lands', () => {
    const { world: before } = atTheVillage();
    const { world: after } = back(before);
    after.start();
    for (const w of [before, after]) {
      endStop(w);
      w.step();
    }
    expect(after.biome).toBe(before.biome);
  });

  it('does not wait before it starts to be over, nor gives more day than there was', () => {
    const { world: w } = atTheVillage(1);
    // Everybody is ready: the clock has jumped, and whoever goes away takes it back.
    w.clock = sec(20);
    w.setReady(0, true);
    w.step();
    expect(w.clock).toBeGreaterThan(sec(50));
    expect(journeyOf(w)!.clock).toBe(sec(20) + 1);
    // On the way down, it is as if they had arrived.
    Object.assign(w, { leg: Leg.Descent, clock: 30, hurry: { most: 0, all: 0, jumped: 0 } });
    expect(journeyOf(w)!.clock).toBe(STOP.arrives);
  });

  it('only exists at a village', () => {
    const { world: w } = atTheVillage();
    for (const leg of [Leg.Road, Leg.Pass, Leg.LastNight]) {
      w.leg = leg;
      expect(journeyOf(w)).toBeNull();
    }
    Object.assign(w, { leg: Leg.Village, phase: Phase.Lost });
    expect(savedOf(w)).toEqual({ v: 1, village: w.village, journey: null });
  });

  it('each one finds what they had in their seat, and a new one takes nothing of anybody while there is a seat of nobody', () => {
    const { world: before } = atTheVillage(3);
    before.players.get(2)!.upgrades = [Upgrade.HeavyPulp];
    before.players.get(1)!.hp = 33;
    // Two of the three come back: the one of the last seat, and another one from a browser that knows nothing.
    const host = back(before, [2]);
    expect([...host.world.players.keys()]).toEqual([2]);
    expect(host.world.players.get(2)!.upgrades).toEqual([Upgrade.HeavyPulp]);
    expect(host.join()).toBe(3);
    expect(host.world.players.get(3)!.hp).toBe(PLAYER.hp);
    expect(host.join(0)).toBe(0);
    expect(host.world.players.get(0)!.hp).toBe(55);
    // Whoever leaves before it starts leaves it there too, and it is the last one to be given away.
    host.leave(0);
    expect(host.join()).toBe(1);
    expect(host.world.players.get(1)!.hp).toBe(33);
    expect(host.join()).toBe(0);
    expect(host.world.players.get(0)!.hp).toBe(55);
    host.command(0, { t: 'start' });
    expect(
      journeyOf(host.world)!
        .players.map(({ id }) => id)
        .toSorted((a, b) => a - b),
    ).toEqual([0, 1, 2, 3]);
  });

  it('keeps what those who left had, and whoever had fallen is still down', () => {
    const host = atTheVillage(2);
    host.leave(1);
    Object.assign(host.world.players.get(0)!, { hp: 0, downed: true });
    const { world } = back(host.world, [0, 1]);
    expect(world.players.get(0)).toMatchObject({ hp: 0, downed: true });
    expect(world.players.get(1)).toMatchObject({ downed: false });
  });

  it('has its own difficulty', () => {
    const host = back(atTheVillage().world);
    host.command(0, { t: 'difficulty', difficulty: Difficulty.Normal });
    expect(host.world.difficulty).toBe(Difficulty.Hard);
  });

  it('the leader can start another one instead, and the village is still there', () => {
    const { world: before } = atTheVillage();
    before.village = having(2, [1]);
    const host = back(before, [0, 1]);
    host.command(1, { t: 'anew' });
    expect(host.world.isResumed()).toBe(true);
    host.command(0, { t: 'anew' });
    expect(host.world.isResumed()).toBe(false);
    expect(host.world).toMatchObject({ phase: Phase.Lobby, stretch: 0, day: 1, seed: 99 });
    expect([host.world.village, host.world.players.size]).toEqual([before.village, 2]);
    host.command(0, { t: 'difficulty', difficulty: Difficulty.Normal });
    host.command(0, { t: 'start' });
    host.command(0, { t: 'anew' });
    expect(host.world).toMatchObject({ phase: Phase.Playing, difficulty: Difficulty.Normal, leg: Leg.Road });
  });

  it('can be recorded', () => {
    const host = new RecordedHost(1, () => 3, written(savedOf(atTheVillage().world)));
    host.join(1);
    host.command(1, { t: 'start' });
    for (let i = 0; i < DAY_TICKS; i++) host.step();
    const replay = new Replay(host.recording!);
    while (replay.next());
    expect(replay.world.stretch).toBe(2);
    expect(readState(replay.world)).toEqual(readState(host.world));
  });
});

describe('when it is written down', () => {
  /** What there is to write in each tick, by the leg in which it comes. */
  function follow(w: World) {
    const keeper = new Keeper(),
      news: Saved[] = [];
    return {
      keeper,
      news,
      step: (ticks = 1): void => {
        for (let i = 0; i < ticks; i++) {
          w.step();
          const saved = keeper.after(w);
          if (saved) news.push(saved);
        }
      },
    };
  }

  it('is when the beast gets to the village, with each level that is finished, and when it leaves', () => {
    const { world: w } = atTheVillage(1);
    Object.assign(w, { leg: Leg.Descent, clock: STOP.arrives - 5 });
    const { news, step } = follow(w);
    step(4);
    expect(news).toEqual([]);
    step(2);
    expect(news.map(({ journey }) => journey?.clock)).toEqual([STOP.arrives]);
    // Nothing for each unit: only for a whole level.
    w.village = having(0, [1]);
    step(sec(3));
    expect(news).toHaveLength(1);
    w.village = having(1);
    step();
    expect(news.at(-1)).toMatchObject({ village: having(1), journey: { stretch: 1 } });
    w.village = having(1, [2]);
    w.clock = DAY_TICKS - sec(2);
    step(sec(2) + 5);
    // What was handed over after it, and the last second of the day.
    expect(news).toHaveLength(3);
    expect(news[2].village).toEqual(having(1, [2]));
    expect(news[2].journey!.clock).toBeGreaterThan(DAY_TICKS - sec(1) - 2);
    step(sec(20));
    expect(news).toHaveLength(3);
  });

  it('is also when the journey ends, and then there is none to go on with', () => {
    for (const phase of [Phase.Won, Phase.Lost]) {
      const { world: w } = atTheVillage(1);
      Object.assign(w, { leg: Leg.Road, clock: 0 });
      const { news, step, keeper } = follow(w);
      step(3);
      expect(keeper.atTheEnd(w)).toBeNull();
      w.phase = phase;
      step(3);
      expect(news).toEqual([{ v: 1, village: w.village, journey: null }]);
    }
  });

  it('of a room that ends at the village, what there is then', () => {
    const { world: w } = atTheVillage(1);
    w.village = having(0, [2]);
    expect(new Keeper().atTheEnd(w)).toEqual(savedOf(w));
    w.phase = Phase.Lobby;
    expect(new Keeper().atTheEnd(w)).toBeNull();
  });

  it('starts again with another journey', () => {
    const { world: w } = atTheVillage(1);
    const { keeper } = follow(w);
    keeper.after(w);
    w.phase = Phase.Lost;
    expect(keeper.after(w)).not.toBeNull();
    const next = new GameHost(1, () => 1).world;
    next.start();
    expect([keeper.after(next), keeper.after(next)]).toEqual([null, null]);
  });
});

describe('reading what was written', () => {
  const sample = (): Saved => {
    const { world: w } = atTheVillage();
    w.village = { ...having(1, [2, 1], true), relics: [Biome.Ice] };
    return JSON.parse(JSON.stringify(savedOf(w))) as Saved;
  };
  const change = (path: string, value: unknown): unknown => {
    const saved = sample() as unknown as Record<string, unknown>;
    const keys = path.split('.'),
      last = keys.pop()!;
    let at = saved;
    for (const key of keys) at = at[key] as Record<string, unknown>;
    at[last] = value;
    return saved;
  };

  it('gives back the same', () => {
    expect(readSaved(sample())).toEqual(sample());
    expect(readSaved({ v: 1, village: RUINS, journey: null })).toEqual({ v: 1, village: RUINS, journey: null });
  });

  it.each([
    ['v', 2],
    ['village', null],
    ['village.v', 2],
    ['village.relics', [99]],
    ['village.relics', 'x'],
    ['village.works', []],
    ['village.works', { 99: { level: 0, given: [], relic: false } }],
    ['village.works', { '0.0': { level: 0, given: [], relic: false } }],
    ['village.works', { 0: null }],
    ['village.works.0.level', -1],
    ['village.works.0.given', [1.5]],
    ['village.works.0.given', 3],
    ['village.works.0.relic', 1],
    ['journey', undefined],
    ['journey', 'x'],
    ['journey.seed', 1.5],
    ['journey.route', 77],
    ['journey.difficulty', 9],
    ['journey.stretch', null],
    ['journey.clock', Number.NaN],
    ['journey.food', '60'],
    ['journey.content', 1],
    ['journey.boons', [99]],
    ['journey.boons', Array.from({ length: 1000 }, () => Boon.DeepBarn)],
    ['journey.choice', {}],
    ['journey.stock', [1.5]],
    ['journey.plots', [null]],
    ['journey.plots.0.stage', 9],
    ['journey.plots.0.crop', 99],
    ['journey.plots.0.crop', '0'],
    ['journey.plots.0.compost', null],
    ['journey.players', [null]],
    ['journey.players.1.id', 0],
    ['journey.players.0.upgrades', [999]],
    ['journey.players', Array.from({ length: 5 }, (_, id) => ({ id, hp: 1, upgrades: [], offer: [] }))],
  ])('does not accept %s: %j', (path, value) => {
    expect(readSaved(change(path, value))).toBeNull();
  });

  it.each([null, 3, 'x', [], {}])('does not accept %j', (raw) => expect(readSaved(raw)).toBeNull());

  it('a plot remembers whether it grows wild, and one of before the workshop does not', () => {
    const { world } = atTheVillage();
    world.plots[2].wild = true;
    const saved = JSON.parse(JSON.stringify(savedOf(world)));
    const wild = (): unknown[] => readSaved(saved)!.journey!.plots.map((plot) => plot.wild);
    expect(wild()).toEqual(world.plots.map((_, i) => i === 2));
    for (const plot of saved.journey.plots) delete plot.wild;
    expect(wild()).toEqual(world.plots.map(() => false));
  });

  it('what has other limits gets those of now, and the game can go on with it', () => {
    const saved = readSaved({
      ...sample(),
      journey: {
        ...sample().journey,
        stretch: STRETCHES + 3,
        clock: DAY_TICKS * 9,
        beastHp: 9999,
        food: -4,
        stock: [500],
        plots: [],
        players: [{ id: 0, hp: 9999, upgrades: [Upgrade.HeavyPulp, Upgrade.HeavyPulp], offer: [] }],
      },
    });
    expect(saved!.journey).toMatchObject({ stretch: STRETCHES - 2, clock: DAY_TICKS - 1, food: 0 });
    expect(saved!.journey!.stock).toEqual(CROPS.map((_, i) => (i === 0 ? BARN_MOST : 0)));
    expect(saved!.journey!.players[0].upgrades).toEqual([Upgrade.HeavyPulp]);
    const host = new GameHost(1, () => 1, saved);
    host.join();
    host.command(0, { t: 'start' });
    for (let i = 0; i < sec(5); i++) host.step();
    expect(host.world.phase).toBe(Phase.Playing);
    expect(
      readSaved(
        change(
          'journey.plots',
          Array.from({ length: 50 }, () => sample().journey!.plots[2]),
        ),
      )!.journey!.plots,
    ).toHaveLength(PLOTS.length);
  });

  it('nobody goes on with what their team could not have been offered', () => {
    const { SlowFire, LongEmber, OakSling, HeavyPulp } = Upgrade,
      one = { id: 0, hp: 50, upgrades: [HeavyPulp, SlowFire, LongEmber] as UpgradeId[] },
      players = [{ ...one, offer: [OakSling, LongEmber, HeavyPulp, Upgrade.HardGrain] as UpgradeId[] }];
    const read = (level: number): unknown => {
      const saved = sample(),
        works = { [Building.Workshop]: { level, given: [], relic: false } },
        journey = { ...saved.journey, players };
      return readSaved({ ...saved, village: { ...RUINS, works }, journey })?.journey?.players[0];
    };
    expect(read(0)).toMatchObject({ upgrades: [HeavyPulp, LongEmber], offer: [Upgrade.HardGrain] });
    // With the workshop, what does not go with it is what is left out.
    expect(read(1)).toMatchObject({ upgrades: [HeavyPulp, SlowFire], offer: [Upgrade.HardGrain] });
    // Whoever had more of the workshop than what is offered now keeps them, but gets no more.
    players[0].upgrades = [SlowFire, OakSling, Upgrade.WickPumpkin];
    players[0].offer = [Upgrade.WildSeed, HeavyPulp, Upgrade.HardGrain];
    expect(read(1)).toMatchObject({ upgrades: players[0].upgrades, offer: [Upgrade.HardGrain] });
    // Without chili, nothing that speaks of it.
    expect(canOffer(SlowFire, [], [Crop.Corn, Crop.Chili], 1)).toBe(true);
    expect(canOffer(SlowFire, [], [Crop.Corn, Crop.Pumpkin], 1)).toBe(false);
  });

  it('nobody loses a level because now it asks for something else', () => {
    const levels = BUILDINGS[Granary].levels.length;
    const mended = (level: number, given: number[], relic = false) => {
      const village = mendVillage(having(level, given, relic));
      expect(isVillage(village)).toBe(true);
      return village!.works[Granary];
    };
    expect(mended(1, [2, 1])).toEqual({ level: 1, given: [2, 1], relic: false });
    // It has more than what is asked for, or of what nobody asks for.
    expect(mended(1, [500, 0, 0, 7])!.given).toHaveLength(CROPS.length);
    expect(mended(1, [500, 500, 500], true)).toEqual({ level: 2, given: [], relic: false });
    // There are fewer levels.
    expect(mended(levels + 4, [3], true)).toEqual({ level: levels, given: [], relic: false });
    expect(mended(levels, [3])).toEqual({ level: levels, given: [], relic: false });
  });
});

/** What `Saved` does not have, and what there is instead for whoever comes back. */
const LEFT_OUT: Record<string, string> = {
  tick: 'starts again',
  phase: 'they wait in the lobby',
  leg: 'always the village',
  biome: 'always that of the valley',
  distance: 'zero until the next stretch',
  night: 'always day',
  overtime: 'only of the last night',
  haste: 'lasts a few seconds',
  hurry: 'nobody is ready yet',
  luck: 'how the last vote ended, which everybody has seen',
  enemies: 'none at the village',
  projectiles: 'nobody shoots there',
  spoils: 'as if they had already fallen, with the rest of what is on the ground',
  events: 'what happened in the last step',
  iced: 'the ice melts when the White Hunger falls',
  dimmed: 'the lanterns are lit again when she falls',
};

it('has all that there is in the world, or says why not', () => {
  const { world } = atTheVillage(),
    // What is told of the days before is not part of the state: nothing of the game reads it.
    { past: _, ...journey } = journeyOf(world)!,
    kept = Object.keys({ ...journey, village: null });
  expect(Object.keys(readState(world)).toSorted()).toEqual([...kept, ...Object.keys(LEFT_OUT)].toSorted());
});
