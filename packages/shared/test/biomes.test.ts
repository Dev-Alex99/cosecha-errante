import { describe, expect, it } from 'vitest';
import {
  BEAST,
  BIOMES,
  Biome,
  Btn,
  CROPS,
  Crop,
  DAY_TICKS,
  DRAWN,
  GameHost,
  Leg,
  NIGHT_TICKS,
  Phase,
  STRETCHES,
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
import { endStop } from './stop.ts';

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
/** The last night of the stretch ends in the next tick, and nothing of it is left. */
function cross(host: GameHost): void {
  const w = host.world;
  Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [], ...PLAIN });
  host.step();
  endStop(w);
  host.step();
}
/** Where a game walks in each stretch. `live` is what happens in each one. */
function journey(host: GameHost, live?: (host: GameHost) => void): BiomeId[] {
  return Array.from({ length: STRETCHES }, (_, i) => {
    if (i > 0) cross(host);
    expect(host.world.stretch).toBe(i);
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
      const quiet = journey(sail({ seed }));
      const random = seeded(seed);
      const busy = journey(sail({ seed, players: 3 }), (host) => {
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

  it('empieza en el bosque, no repite, y cada uno de los otros va segundo tantas veces como los demás', () => {
    const journeys = Array.from({ length: 300 }, (_, seed) => journey(sail({ seed })));
    for (const biomes of journeys) {
      expect(biomes[0]).toBe(Biome.Forest);
      expect(new Set(biomes)).toEqual(new Set(EVERY));
    }
    const second = journeys.filter((biomes) => biomes[1] === Biome.Volcano).length;
    expect(second / journeys.length).toBeCloseTo(0.5, 1);
  });

  it.each(EVERY)('puede ser siempre por el mismo, también en la primera etapa: %i', (biome) => {
    expect(journey(sail({ route: biome }))).toEqual([biome, biome, biome]);
  });

  it('no cambia hasta que se cruza el paso, ni se elige con la partida empezada', () => {
    const host = sail({ seed: 3 });
    const w = host.world;
    w.setRoute(Biome.Ice);
    for (const [night, clock] of [
      [false, DAY_TICKS - 1],
      [true, NIGHT_TICKS - 1],
    ]) {
      Object.assign(w, { night, clock, enemies: [] });
      host.step();
      expect(w.biome).toBe(Biome.Forest);
    }
    expect(w).toMatchObject({ day: 2, route: DRAWN });
  });
});

describe('quién se entera', () => {
  /** What each player is told of the biome in the next step, or null if they get no news. */
  const told = (host: GameHost): (BiomeId | null)[] => [...host.step()!.values()].map(({ run }) => run?.biome ?? null);

  it('cada uno al cruzar el paso, quien entra tarde y quien vuelve, y nadie más', () => {
    const host = sail({ players: 2 });
    expect(told(host)).toEqual([Biome.Forest, Biome.Forest]);
    expect(told(host)).toEqual([null, null]);
    const w = host.world;
    Object.assign(w, { leg: Leg.LastNight, night: true, clock: NIGHT_TICKS - 1, enemies: [] });
    // The valley of the village is a forest too.
    expect(told(host)).toEqual([Biome.Forest, Biome.Forest]);
    endStop(w);
    const now = told(host);
    expect(now).toEqual([w.biome, w.biome]);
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

  it('otra travesía empieza en el bosque, y con otra semilla puede ir por otro sitio', () => {
    let seed = 0;
    const host = new GameHost(1, () => ++seed);
    host.join();
    host.command(0, { t: 'start' });
    const journeys = Array.from({ length: 12 }, () => {
      const biomes = journey(host);
      host.world.phase = Phase.Lost;
      host.step();
      host.command(0, { t: 'restart' });
      expect(told(host)).toEqual([Biome.Forest]);
      return String(biomes);
    });
    expect(new Set(journeys).size).toBe(2);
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
    host.world.plots[0] = { stage, crop: Crop.Corn, t, patience: 1, compost: false, wild: false, frozen: false };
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
  ] as const)('al cruzar a otro sitio, cada una sigue desde donde iba: fase %i', (stage, rule) => {
    // A seed whose second stretch is each one of the others.
    for (const biome of EVERY.slice(1)) {
      const seed = Array.from({ length: 50 }, (_, i) => i).find((i) => journey(sail({ seed: i }))[1] === biome)!;
      const host = sail({ seed });
      const w = host.world;
      const half = Math.round(corn[rule] / 2);
      w.plots[0] = { stage, crop: Crop.Corn, t: half, patience: 1, compost: false, wild: false, frozen: false };
      cross(host);
      expect(w.biome).toBe(biome);
      // The plants grow after the clock: of the two ticks, one is in the valley and the other already in the new biome.
      const pace = 1 / BIOMES[biome][rule];
      expect(w.plots[0].stage).toBe(stage);
      expect(w.plots[0].t).toBeCloseTo(half + 1 + pace);
      w.enemies = [];
      about(lasts(host) + 1, (corn[rule] - half - 1) * BIOMES[biome][rule]);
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
