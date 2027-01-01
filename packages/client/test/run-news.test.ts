import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Biome,
  Boon,
  Btn,
  Crop,
  Difficulty,
  EnemyKind,
  Leg,
  RUINS,
  USUAL_SEEDS,
  Guest,
  Upgrade,
  type BiomeId,
  type RunState,
  storeOf,
} from '@ce/shared';
import { SETS_OFF, biomeNews } from '../src/alerts.ts';
import { sleepFor } from '../src/asleep.ts';
import { NEXT, RESTS_NEWS } from '../src/entities/pass.ts';
import { RunNews } from '../src/run-news.ts';
import { table } from './table.ts';

type Upgrades = RunState['players'][number]['upgrades'];

vi.mock('../src/sound/audio.ts', () => ({ play() {}, silence() {}, setScene() {}, prepare() {}, listenFrom() {} }));

beforeEach(() => vi.stubGlobal('document', { hidden: false }));

describe('lo que dice el servidor de la travesía', () => {
  const news = (sap: number) => ({
    difficulty: Difficulty.Normal,
    stretch: 0,
    since: 1,
    biome: Biome.Forest,
    lands: [],
    roads: [],
    ahead: null,
    seeds: USUAL_SEEDS,
    leader: 0,
    sap,
    boons: [],
    choice: [],
    iced: storeOf(0, 0, 0),
    dimmed: [],
    luck: false,
    resumes: false,
    village: RUINS,
    tale: null,
    players: [],
  });

  it('qué tierra es no se dice hasta que se ha podido leer qué día es, tarden lo que tarden en abrir los ojos', () => {
    const waits = (asleep: number): number => {
      sleepFor(asleep);
      const all = new RunNews();
      all.begin({ tick: 1, day: 4, night: false, clock: 0, leg: Leg.Road });
      for (const run of [news(0), { ...news(0), stretch: 1, biome: Biome.Volcano }]) {
        all.add(run);
        all.date(1);
        all.next(2);
      }
      sleepFor(0);
      for (let i = 1; i < 100; i++) if (all.headline(0.1, false)) return i / 10;
      return Infinity;
    };
    vi.stubGlobal('document', { querySelector: () => ({ checkVisibility: () => true }) });
    expect(waits(0)).toBeCloseTo(NEXT, 0);
    expect(waits(1000) - waits(0)).toBeCloseTo(1, 0);
  });

  it('se ve cuando la pantalla llega a ese momento, con lo demás que pasó entonces', () => {
    const { host, game, deliver, deaths } = table();
    const seen: [sap: number, deaths: number][] = [];
    game.onRun = ({ sap }) => {
      seen.push([sap, deaths.length]);
    };
    game.welcome(0, 2);
    game.updateRun(news(0));
    deliver(2);
    // Nobody has seen what was before.
    expect(seen).toEqual([[0, 0]]);
    deliver(20);
    const w = host.world;
    w.killEnemy(w.spawnEnemy(EnemyKind.Corn, 150, 0)!);
    game.updateRun(news(1));
    const { tick } = w;
    while (seen.length < 2 && w.tick < tick + 30) deliver(1);
    // Not with the news, but with the death that brought it.
    expect(w.tick).toBeGreaterThan(tick + 2);
    expect(seen).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });

  it('lo elegido para el caparazón se levanta a la vista de todos, y lo que ya estaba, no', () => {
    const { game, deliver, raised } = table();
    game.welcome(0, 2);
    game.updateRun({ ...news(0), boons: [Boon.Well] });
    deliver(20);
    expect(raised).toEqual([[expect.objectContaining({ boons: [Boon.Well] }), false]]);
    game.updateRun({ ...news(0), boons: [Boon.Well, Boon.DeepBarn] });
    deliver(20);
    expect(raised.slice(1)).toEqual([[expect.objectContaining({ boons: [Boon.Well, Boon.DeepBarn] }), true]]);
  });

  it('que empieza el viaje se dice a quien está al principio, y no a quien entra más tarde', () => {
    const start = { tick: 0, day: 1, night: false, clock: 0, leg: Leg.Road as Leg };
    const says = (more: Partial<typeof start>, biome: BiomeId = Biome.Forest) => {
      const one = new RunNews();
      one.begin({ ...start, ...more });
      one.here = biome;
      return one.headline(0, false);
    };
    expect(says({})).toBe(SETS_OFF);
    expect(says({ clock: 0.09 })).toBe(SETS_OFF);
    for (const later of [{ clock: 0.1 }, { night: true }, { day: 2 }]) expect(says(later)).toBeNull();
    expect(says({}, Biome.Volcano)).toEqual(biomeNews(Biome.Volcano, 0));
    expect(says({ day: 2 }, Biome.Volcano)).toEqual(biomeNews(Biome.Volcano, 0));
  });

  it('a quien entra con la bestia en el pueblo se le dice una vez, y después, la tierra a la que va', () => {
    const one = new RunNews();
    one.begin({ tick: 0, day: 4, night: false, clock: 0.3, leg: Leg.Village });
    expect([one.headline(0, true), one.headline(60, true)]).toEqual([RESTS_NEWS, null]);
    // The map comes out after it.
    expect(RESTS_NEWS[3]).toBe(true);
    one.stretch = 1;
    expect(one.headline(60, false)).toEqual(biomeNews(Biome.Forest, 1));
    // Whoever comes in on the way down is told when the beast lies there, as everybody.
    one.begin({ tick: 0, day: 4, night: false, clock: 0, leg: Leg.Descent });
    expect(one.headline(0, true)).toBeNull();
  });

  it('lo que puede venir después se sabe entero: primero lo que va ganando, y lo demás que se puede votar', () => {
    const { game, deliver, drawn } = table();
    game.welcome(0, 2);
    const comes = (run: object): readonly number[] => {
      game.updateRun({ ...news(0), ...run });
      deliver(20);
      return drawn.at(-1)!.comes;
    };
    expect(comes({})).toEqual([]);
    expect(comes({ ahead: Biome.Ice })).toEqual([Biome.Ice]);
    const roads = [Biome.Volcano, Biome.Ice];
    expect(comes({ roads, ahead: Biome.Ice })).toEqual([Biome.Ice, Biome.Volcano]);
    expect(comes({ roads, ahead: Biome.Volcano })).toEqual([Biome.Volcano, Biome.Ice]);
  });

  it('no espera a nada con la pestaña oculta, ni a la partida anterior si empieza otra', () => {
    const { host, game, deliver } = table();
    const seen: number[] = [];
    game.onRun = ({ sap }) => {
      seen.push(sap);
    };
    game.welcome(0, 2);
    deliver(20);
    vi.stubGlobal('document', { hidden: true });
    game.updateRun(news(3));
    deliver(2);
    expect(seen).toEqual([3]);
    vi.stubGlobal('document', { hidden: false });
    deliver(20);
    game.updateRun(news(4));
    deliver(2);
    expect(seen).toEqual([3]);
    host.world.hurtBeast(9999);
    host.command(0, { t: 'restart' });
    game.updateRun(news(0));
    deliver(10);
    expect(seen).toEqual([3, 4, 0]);
  });

  it('de la conexión anterior no queda nada por ver', () => {
    const { game, deliver } = table();
    const seen: number[] = [];
    game.onRun = ({ sap }) => {
      seen.push(sap);
    };
    game.welcome(0, 2);
    deliver(20);
    game.updateRun(news(4));
    game.welcome(0, 2);
    game.updateRun(news(5));
    deliver(10);
    expect(seen).toEqual([5]);
  });

  it('cambia lo que se predice en cuanto llega', () => {
    const { game } = table();
    game.welcome(0, 2);
    const mine = {
      id: 0,
      guest: Guest.Usual,
      hat: null,
      upgrades: [Upgrade.HardGrain],
      offer: [],
      vote: null,
      road: null,
      ready: false,
    };
    game.updateRun({ ...news(2), players: [mine] });
    expect(game.stats.kernelHits).toBe(2);
  });
});

it('un grano duro que se dispara atraviesa al primero y se acaba en el segundo, sin esperar al servidor', () => {
  const { host, game, controls, drawn, deliver } = table();
  const w = host.world;
  w.enemies = [];
  w.stock[Crop.Corn] = 9;
  Object.assign(w.players.get(0)!.mover, { x: -80, y: 90 });
  Object.assign(w.players.get(1)!.mover, { x: -200, y: -60 });
  const foes = [-40, 10].map((x) => Object.assign(w.spawnEnemy(EnemyKind.Tick, x, 90)!, { hp: 900, maxHp: 900 }));
  // Nobody moves.
  w.step = () => {
    w.tick++;
  };
  w.applyInput = () => {};
  game.welcome(0, 2);
  const reach = (upgrades: Upgrades): { x: number; y: number }[] => {
    game.updateRun({
      difficulty: Difficulty.Normal,
      stretch: 0,
      since: 1,
      biome: Biome.Forest,
      lands: [],
      roads: [],
      ahead: null,
      seeds: USUAL_SEEDS,
      leader: 0,
      sap: 0,
      boons: [],
      choice: [],
      iced: storeOf(0, 0, 0),
      dimmed: [],
      luck: false,
      resumes: false,
      village: RUINS,
      tale: null,
      players: [{ id: 0, guest: 0, hat: null, upgrades, offer: [], vote: null, road: null, ready: false }],
    });
    deliver(6);
    Object.assign(controls, { buttons: Btn.Use });
    controls.sample = () => ({ mx: 0, my: 0, ax: 50, ay: 90, buttons: controls.buttons, crop: Crop.Corn });
    game.frame(1 / 30);
    controls.buttons = 0;
    const last = new Map<object, { x: number; y: number }>();
    for (let i = 0; i < 20; i++) {
      for (const g of drawn.at(-1)!.ghosts) last.set(g, { x: g.x, y: g.y });
      game.frame(1 / 30);
    }
    deliver(30);
    return [...last.values()];
  };
  const middle = (all: { x: number; y: number }[]): number =>
    Math.max(...all.filter(({ y }) => Math.abs(y - 90) < 9).map(({ x }) => x));
  expect(middle(reach([]))).toBeLessThan(foes[0].x);
  const far = middle(reach([Upgrade.HardGrain]));
  expect(far).toBeGreaterThan(foes[0].x + 10);
  expect(far).toBeLessThan(foes[1].x);
});
