import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BIOMES,
  Biome,
  Btn,
  CROPS,
  Crop,
  DRAWN,
  GameHost,
  Leg,
  NIGHT_TICKS,
  Phase,
  Stage,
  World,
  atNightfall,
  encodeSnapshot,
  runState,
  untilNightfall,
  type BiomeId,
  type Route,
} from '../src/index.ts';
import { seeded } from './random.ts';

const EVERY = Object.values(Biome);
const corn = CROPS[Crop.Corn];

function sail({ route = DRAWN, seed = 1, players = 1 }: { route?: Route; seed?: number; players?: number }): GameHost {
  const host = new GameHost(1, () => seed);
  for (let id = 0; id < players; id++) host.join();
  host.world.setRoute(route);
  host.command(0, { t: 'start' });
  return host;
}
/** With enough to eat, and not so much that it helps the plants. */
const PLAIN = { food: BEAST.contentUntil - 5, content: false };
/** The night ends in the next tick, and nothing of it is left. */
function dawn(host: GameHost): void {
  const w = host.world;
  Object.assign(w, { night: true, clock: NIGHT_TICKS - 1, enemies: [], distance: 0, ...PLAIN });
  host.step();
}
/** Where a game walks on each of its first days. `live` is what happens in each one. */
function journey(host: GameHost, days: number, live?: (host: GameHost) => void): BiomeId[] {
  return Array.from({ length: days }, (_, i) => {
    if (i > 0) dawn(host);
    expect(host.world.day).toBe(i + 1);
    live?.(host);
    return host.world.biome;
  });
}

it('el azar de una partida es mulberry32, el de siempre', () => {
  const w = new World(1);
  expect([w.random(), w.random(), w.random()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
});

describe('por dónde camina la bestia', () => {
  it('lo decide la semilla, y no lo que pasa en la partida', () => {
    for (const seed of [1, 2, 7920]) {
      const quiet = journey(sail({ seed }), 8);
      const random = seeded(seed);
      const busy = journey(sail({ seed, players: 3 }), 8, (host) => {
        for (let i = random() * 9; i > 0; i--) host.world.random();
        for (let seq = 1; seq < 40; seq++) {
          const input = { seq: host.world.tick + 1, mx: 90, my: seq, ax: 5, ay: 5, buttons: Btn.Fire, crop: 0 };
          host.input(1, input);
          host.step();
        }
      });
      expect(busy).toEqual(quiet);
    }
  });

  it('empieza en el bosque, cambia cada día y con otra semilla es otro camino', () => {
    const journeys = Array.from({ length: 40 }, (_, seed) => journey(sail({ seed }), 6));
    for (const days of journeys) {
      expect(days[0]).toBe(Biome.Forest);
      for (let i = 1; i < days.length; i++) expect(days[i]).not.toBe(days[i - 1]);
    }
    // After the first day, none is left out on any of them: neither can the one of the day before that come back.
    for (const day of [2, 3, 4, 5]) expect(new Set(journeys.map((days) => days[day]))).toEqual(new Set(EVERY));
    expect(new Set(journeys.map(String)).size).toBeGreaterThan(15);
  });

  it.each(EVERY)('puede ser siempre por el mismo, también el primer día: %i', (biome) => {
    expect(journey(sail({ route: biome }), 3)).toEqual([biome, biome, biome]);
  });

  it('no cambia hasta que amanece, ni se elige con la partida empezada', () => {
    const host = sail({ seed: 3 });
    const w = host.world;
    dawn(host);
    const today = w.biome;
    w.setRoute(EVERY.find((biome) => biome !== today)!);
    Object.assign(w, { clock: 0, night: true });
    host.step();
    expect([w.day, w.biome]).toEqual([2, today]);
    expect(w.route).toBe(DRAWN);
  });
});

describe('quién se entera', () => {
  /** What each player is told of the biome in the next step, or null if they get no news. */
  const told = (host: GameHost): (BiomeId | null)[] => [...host.step()!.values()].map(({ run }) => run?.biome ?? null);

  it('en el paso ya no camina, así que amanece donde estaba', () => {
    // On this seed, the second day is somewhere else.
    const seed = [1, 2, 3, 4, 5].find((one) => journey(sail({ seed: one }), 2)[1] !== Biome.Forest)!;
    const host = sail({ seed });
    host.world.leg = Leg.Pass;
    expect(journey(host, 2)).toEqual([Biome.Forest, Biome.Forest]);
  });

  it('cada uno al amanecer, quien entra tarde y quien vuelve, y nadie más', () => {
    const host = sail({ players: 2 });
    expect(told(host)).toEqual([Biome.Forest, Biome.Forest]);
    expect(told(host)).toEqual([null, null]);
    const w = host.world;
    Object.assign(w, { night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    const today = told(host);
    expect(today).toEqual([w.biome, w.biome]);
    expect(w.biome).not.toBe(Biome.Forest);
    host.join();
    // The others learn that somebody came in.
    expect(told(host)).toEqual([w.biome, w.biome, w.biome]);
    host.setAbsent(1, true);
    host.step();
    host.reconnect(1);
    host.setAbsent(1, false);
    expect(told(host)).toEqual([null, w.biome, null]);
  });

  it('otra travesía empieza en el bosque, y con otra semilla va por otro sitio', () => {
    let seed = 0;
    const host = new GameHost(1, () => ++seed);
    host.join();
    host.world.setRoute(DRAWN);
    host.command(0, { t: 'start' });
    const first = journey(host, 7);
    host.world.phase = Phase.Lost;
    host.step();
    host.command(0, { t: 'restart' });
    expect(told(host)).toEqual([Biome.Forest]);
    const second = journey(host, 7);
    expect(second[0]).toBe(Biome.Forest);
    expect(new Set(second).size).toBeGreaterThan(1);
    expect(second).not.toEqual(first);
  });

  it('no ocupa nada en el snapshot', () => {
    const { world } = sail({});
    const before = encodeSnapshot(world);
    for (const biome of EVERY) {
      world.biome = biome;
      expect(encodeSnapshot(world)).toEqual(before);
      expect(runState(world, 0).biome).toBe(biome);
    }
  });
});

describe('las plantas en cada bioma', () => {
  function plant(route: Route, stage: number, t = 0): GameHost {
    const host = sail({ route });
    Object.assign(host.world, { enemies: [], clock: 0, ...PLAIN });
    host.world.plots[0] = { stage, crop: Crop.Corn, t, patience: 1, compost: false };
    return host;
  }
  /** Ticks until the plant leaves that stage, with the beast always the same. */
  function lasts(host: GameHost, beast = PLAIN): number {
    const w = host.world,
      { stage } = w.plots[0];
    let ticks = 0;
    for (; w.plots[0].stage === stage && w.phase === Phase.Playing; ticks++) {
      Object.assign(w, beast);
      host.step();
    }
    return ticks;
  }
  /** Adding fractions up can need one tick more. */
  const about = (ticks: number, expected: number): void => {
    expect(ticks).toBeGreaterThanOrEqual(expected);
    expect(ticks).toBeLessThanOrEqual(Math.ceil(expected) + 1);
  };

  it.each(EVERY)('tardan en crecer y aguantan maduras lo que dice su archivo: %i', (biome) => {
    const { grow, ripe } = BIOMES[biome];
    about(lasts(plant(biome, Stage.Growing)), corn.grow * grow);
    about(lasts(plant(biome, Stage.Ripe)), corn.ripe * ripe);
    // What warns that it is about to wake up warns for as long everywhere.
    expect(lasts(plant(biome, Stage.Restless))).toBe(corn.restless);
  });

  it('en el bosque, ni un tick de diferencia con lo que dice su cultivo', () => {
    expect([BIOMES[Biome.Forest].grow, BIOMES[Biome.Forest].ripe]).toEqual([1, 1]);
    expect(lasts(plant(Biome.Forest, Stage.Growing))).toBe(corn.grow);
  });

  it.each(EVERY)('una bestia contenta las hace crecer más deprisa, además del bioma, y maduras no: %i', (biome) => {
    const { grow, ripe } = BIOMES[biome];
    const content = { food: BEAST.content + 5, content: true };
    about(lasts(plant(biome, Stage.Growing), content), (corn.grow * grow) / BEAST.contentGrowth);
    about(lasts(plant(biome, Stage.Ripe), content), corn.ripe * ripe);
    expect(lasts(plant(biome, Stage.Restless), content)).toBe(corn.restless);
  });

  it.each([
    [Stage.Growing, 'grow'],
    [Stage.Ripe, 'ripe'],
  ] as const)('al amanecer en otro sitio, cada una sigue desde donde iba: fase %i', (stage, rule) => {
    // A seed whose second day is each one of the others.
    for (const biome of EVERY.slice(1)) {
      const seed = Array.from({ length: 50 }, (_, i) => i).find((i) => journey(sail({ seed: i }), 2)[1] === biome)!;
      const host = sail({ seed });
      const w = host.world;
      const half = Math.round(corn[rule] / 2);
      w.plots[0] = { stage, crop: Crop.Corn, t: half, patience: 1, compost: false };
      dawn(host);
      expect(w.biome).toBe(biome);
      // The plants grow after the clock: that tick is already of the new day.
      const pace = 1 / BIOMES[biome][rule];
      expect(w.plots[0].stage).toBe(stage);
      expect(w.plots[0].t).toBeCloseTo(half + pace);
      w.enemies = [];
      about(lasts(host) + 1, (corn[rule] - half) * BIOMES[biome][rule]);
    }
  });
});

it.each(EVERY)('la luna de la barra acierta igual en todos: %i', (biome) => {
  const host = sail({ route: biome });
  const w = host.world;
  Object.assign(w, { enemies: [], clock: 0, food: 90, haste: 100 });
  const promised = atNightfall(w.distance, w.food, w.haste, 1, untilNightfall(w.night, w.clock));
  while (!w.night && w.phase === Phase.Playing) {
    // It does not run out of food, which is the only thing that the forecast does not know.
    w.food = Math.max(w.food, 5);
    host.step();
  }
  expect(w.distance).toBeCloseTo(promised, 0);
});
