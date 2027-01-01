import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BARN,
  Biome,
  BOONS,
  Boon,
  Btn,
  Building,
  DAY_TICKS,
  Deed,
  Ev,
  LANTERNS,
  LANTERN_REACH,
  Leg,
  PLOTS,
  RUINS,
  SAP,
  Stage,
  TICK_RATE,
  Upgrade,
  World,
  Crop,
  EnemyKind,
  computeShell,
  decodeSnapshot,
  encodeSnapshot,
  runState,
  type BoonId,
  type RunState,
  createMover,
} from '@ce/shared';
import { orderOf, waitingFor, type Waiting } from '../src/choices.ts';
import { councilOf, councilText, crossroadsOf } from '../src/council.ts';
import { cardOf } from '../src/entities/events.ts';
import { BOON_CARDS } from '../src/entities/gifts.ts';
import { EXTRA_BED_NEWS } from '../src/entities/land.ts';
import { SWARM, WORKS } from '../src/entities/works.ts';
import { gainOf, handsOf } from '../src/hands.ts';
import { OwnDeeds } from '../src/own.ts';
import type { FrameData } from '../src/render/moment.ts';
import type { Scene } from '../src/render/layers.ts';
import { Works } from '../src/render/works.ts';
import { RunNews } from '../src/run-news.ts';
import { table } from './table.ts';

const { ExtraBed, DeepBarn, LiveLanterns, StrongRoots, Compost, Well } = Boon;

beforeEach(() => vi.stubGlobal('document', { hidden: false }));

/** Without a screen: what each figure shows, and where. */
const posed = vi.hoisted((): { clip: string; x: number; y: number }[] => []);
vi.mock('../src/render/figure.ts', () => ({
  Figure: class {
    depth = 0;
    draw(art: { name: string }, _: number, x: number, y: number) {
      posed.push({ clip: art.name, x, y });
    }
    hide() {}
  },
}));

describe('lo que dice cada mejora del caparazón', () => {
  it('sale de los números del juego', () => {
    const says = (id: BoonId, has: BoonId[] = []): string =>
      BOON_CARDS[id].text(computeShell(has), computeShell([...has, id]));
    expect(Object.values(Boon).map((id) => [BOONS[id].name, says(id)])).toEqual([
      ['Huerto extra', 'Se abre otro bancal, con 3 parcelas más'],
      ['Granero más hondo', `En el almacén caben ${BARN + 2} y no ${BARN}`],
      ['Faroles vivos', 'Junto a un farol, los parásitos van un 45% más despacio'],
      ['Raíces fuertes', 'Cada mordisco al corazón le quita un 35% menos'],
      ['Abono', 'Las 4 primeras plantas de cada día crecen mucho antes'],
      ['Pozo', 'Al regar una planta se riegan también las de al lado'],
    ]);
    expect(says(DeepBarn, [DeepBarn, DeepBarn])).toBe('En el almacén caben 16 y no 14');
    // From the second time on, it says what there was too.
    expect([LiveLanterns, StrongRoots, Compost, Well].map((id) => says(id, [id]))).toEqual([
      'Junto a un farol, los parásitos van un 60% más despacio, y no un 45%',
      'Cada mordisco al corazón le quita un 50% menos, y no un 35%',
      'Las 8 primeras plantas de cada día crecen mucho antes, y no solo 4',
      'Al regar una planta se riega ya todo su bancal, desde cualquiera de las tres',
    ]);
  });
});

describe('cuando el equipo gana una', () => {
  const having = (boons: BoonId[]): RunState => ({ ...runState(new World(1), 0), boons });

  it('la ve quien estaba, y quien entra después la encuentra hecha', () => {
    const news = new RunNews();
    expect(news.shell(having([DeepBarn])).gained).toBeNull();
    expect(news.shell(having([DeepBarn])).gained).toBeNull();
    expect(news.shell(having([DeepBarn, Well]))).toMatchObject({ boons: [DeepBarn, Well], gained: Well });
    // Another game starts without any.
    expect(news.shell(having([])).gained).toBeNull();
    expect(news.shell(having([DeepBarn])).gained).toBe(DeepBarn);
    news.clear();
    expect(news.shell(having([DeepBarn, Well])).gained).toBeNull();
  });

  /** What is said and seen when the team gets the second, with its cards here or still on their way. */
  function getting(luck: boolean, late = false) {
    const { host, game, deliver, banners, shown } = table();
    if (!late) game.gainOf = gainOf;
    game.welcome(0, 2);
    game.updateRun(runState(host.world, 0));
    deliver(20);
    host.world.boons = [DeepBarn];
    game.updateRun({ ...runState(host.world, 0), luck });
    deliver(20);
    return { game, banners, shown };
  }
  const HOLDS = `En el almacén caben ${BARN + 2} y no ${BARN}`;

  it('se anuncia, y el almacén cuenta desde entonces con lo que cabe', () => {
    const { game, banners, shown } = getting(false);
    expect(game.shell.barn).toBe(BARN + 2);
    expect(banners).toEqual([`Granero más hondo. ${HOLDS}`]);
    expect(shown).toContain(BOON_CARDS[DeepBarn].gained);
  });

  it('dice si lo decidió la suerte, para quien pidió otra', () => {
    expect(getting(true).banners).toEqual([`Lo decidió la suerte: Granero más hondo. ${HOLDS}`]);
  });

  it('si sus fichas aún no han llegado, se dice cuál es y vale igual', () => {
    const { game, banners, shown } = getting(false, true);
    expect([game.shell.barn, banners]).toEqual([BARN + 2, ['Granero más hondo']]);
    expect(shown).not.toContain(BOON_CARDS[DeepBarn].gained);
  });

  it('se predice desde la noticia, antes de que se vea', () => {
    const { host, game, controls, deliver, shown } = table();
    game.welcome(0, 2);
    deliver(20);
    Object.assign(host.world.players.get(0)!.mover, PLOTS[1]);
    for (const i of [0, 1, 2]) host.world.plots[i] = { ...host.world.plots[i], stage: Stage.Dry, t: 0 };
    deliver(20);
    host.world.boons = [Well];
    game.updateRun(runState(host.world, 0));
    controls.buttons = Btn.Interact;
    // Not a word from the server.
    for (let i = 0; i < 3; i++) game.frame(1 / 30);
    expect(shown.filter((act) => act === cardOf({ type: Ev.Spill, x: 0, y: 0, a: 0, target: 0 }))).toHaveLength(2);
  });

  it('al amanecer solo se habla de mejorarlo si queda algo que elegir', () => {
    const { host, game, deliver, banners } = table();
    game.welcome(0, 2);
    deliver(20);
    const dawn = (choice: BoonId[]): string | undefined => {
      banners.length = 0;
      game.updateRun({ ...runState(host.world, 0), choice });
      host.world.emit(Ev.Dawn, 0, 0, 2);
      deliver(20);
      return banners.find((text) => text.startsWith('Día 2'));
    };
    expect(dawn([Well])).toContain('mejora su caparazón');
    expect(dawn([])).toBe('Día 2. La bestia sigue en pie');
  });

  it('el bancal que abre no habla de más manos', () => {
    const { host, game, deliver, banners, beds } = table();
    game.welcome(0, 2);
    deliver(60);
    host.world.boons = [ExtraBed];
    deliver(90);
    expect(beds).toEqual([5]);
    expect(banners).toEqual([EXTRA_BED_NEWS]);
  });
});

describe('lo que se elige entre todos', () => {
  const world = new World(1);
  for (const id of [0, 1, 2]) world.addPlayer(id);
  world.boons = [DeepBarn];
  world.choice = [DeepBarn, Compost, Well];
  world.players.get(1)!.vote = Well;
  world.players.get(2)!.vote = Well;
  const run = runState(world, 0);

  it('son cartas con los números de ahora y con quién ha pedido cada una', () => {
    expect(councilOf(run, 0)!.mine).toBeNull();
    const [{ cards }] = handsOf(run, 0, waitingFor(run, 0, null, true));
    expect(cards.map(({ name, votes }) => [name, votes])).toEqual([
      ['Granero más hondo', []],
      ['Abono', []],
      ['Pozo', [1, 2]],
    ]);
    expect(cards[0].text).toBe('En el almacén caben 14 y no 12');
    expect(councilOf(run, 1)!.mine).toBe(Well);
    expect(councilOf({ ...run, choice: [] }, 0)).toBeNull();
  });

  it('a solas no se enseña quién pide qué, y aun así elegir no la da todavía', () => {
    const alone = { ...run, players: [{ ...run.players[1] }] };
    expect(handsOf(alone, 1, waitingFor(alone, 1, null, true))[0].cards.map(({ votes }) => votes)).toEqual([
      [],
      [],
      [],
    ]);
  });

  it('se dice cuánto queda, y a quien ya la ha pedido, cuál', () => {
    const at = (seconds: number, me = 0, night = false, next = true): string =>
      councilText({ clock: (seconds * TICK_RATE) / DAY_TICKS, night }, councilOf(run, me), next);
    expect([at(0), at(7.2), at(90)]).toEqual([
      'Q · Mejora el caparazón · 25 s',
      'Q · Mejora el caparazón · 18 s',
      'Q · Mejora el caparazón · 0 s',
    ]);
    expect(at(5, 1)).toBe('Q · Pides pozo · 20 s');
    // By night there is no time left.
    expect(at(5, 1, true)).toBe('Q · Pides pozo · 0 s');
    // The key is for what waits only for them.
    expect(at(5, 1, false, false)).toBe('Pides pozo · 20 s');
    expect(councilText({ clock: 0, night: false }, null, true)).toBe('');
  });
});

describe('con savia y caparazón a la vez', () => {
  const world = new World(1);
  world.addPlayer(0);
  world.choice = [DeepBarn, Well];
  const hands = (offer: Waiting['standing']['offer'], voting = true): ReturnType<typeof handsOf> => {
    const run = runState(world, 0);
    return handsOf(run, 0, {
      standing: { sap: 0, waiting: 0, taken: [], offer },
      council: voting ? councilOf(run, 0) : null,
      crossroads: crossroadsOf(run, 0),
    });
  };
  const keys = (...of: Parameters<typeof hands>): string[] => hands(...of).map(({ key }) => key);

  it('se puede llegar a las dos, primero a la que no espera, y tras pedir, a cambiar de idea', () => {
    const { HeavyPulp } = Upgrade;
    expect(keys([HeavyPulp])).toEqual(['shell', 'own']);
    world.players.get(0)!.vote = Well;
    expect(keys([HeavyPulp])).toEqual(['own', 'shell']);
    expect(keys([])).toEqual(['shell']);
    expect(keys([HeavyPulp], false)).toEqual(['own']);
    expect(keys([], false)).toEqual([]);
  });

  it('adónde va la bestia va después de lo que es solo suyo, y se ve quién pide cada tierra', () => {
    const w = new World(1);
    for (let id = 0; id < 4; id++) w.addPlayer(id);
    Object.assign(w, { leg: Leg.Village, choice: [DeepBarn, Well] });
    w.village = { ...RUINS, works: { [Building.Lookout]: { level: 1, given: [], relic: false } } };
    w.players.get(0)!.offer = [Upgrade.HeavyPulp];
    w.sap = SAP.opens[0];
    const hand = (): ReturnType<typeof handsOf> => {
      const run = runState(w, 0);
      return handsOf(run, 0, waitingFor(run, 0, null, true));
    };
    const order = (): string[] => hand().map(({ key }) => key);
    expect(order()).toEqual(['shell', 'own', 'road']);
    const [next, other] = runState(w, 0).roads;
    [other, next, other].forEach((road, id) => w.pointTo(id, road));
    expect([0, 1, 2, 3].map((id) => crossroadsOf(runState(w, id), id)!.mine)).toEqual([other, next, other, null]);
    expect(order()).toEqual(['shell', 'own', 'road']);
    w.players.get(0)!.vote = Well;
    expect(order()).toEqual(['own', 'shell', 'road']);
    w.choice = [];
    const roads = hand().at(-1)!;
    expect([roads.title, roads.cards.map(({ id, votes }) => [id, votes])]).toEqual([
      'La próxima tierra',
      [
        [{ road: next }, [1]],
        [{ road: other }, [0, 2]],
      ],
    ]);
    // Each one says how it is there, and who waits.
    const says = Object.fromEntries(roads.cards.map(({ land, text }) => [land!.id, text]));
    expect(says[Biome.Volcano]).toMatch(/^Las plantas crecen deprisa.*: repones antes.* Jefe: El Rescoldo$/);
    expect(says[Biome.Ice]).toMatch(/^Las plantas crecen despacio.*: tardas en reponer.* Jefe: El Hambre Blanca$/);
    for (const id of [1, 2, 3]) w.removePlayer(id);
    expect(
      hand()
        .at(-1)!
        .cards.map(({ votes }) => votes),
    ).toEqual([[], []]);
    expect(waitingFor(runState(w, 0), 0, null, false).crossroads).toBeNull();
  });

  it('cuando acaba la partida ya no espera nada, aunque se quedara a medias', () => {
    world.sap = SAP.opens[0];
    world.players.get(0)!.offer = [Upgrade.HeavyPulp];
    const during = waitingFor(runState(world, 0), 0, null, true);
    expect([during.standing.waiting, during.council?.choice.length]).toEqual([1, 2]);
    const after = waitingFor(runState(world, 0), 0, null, false);
    expect(after).toMatchObject({ standing: { sap: SAP.opens[0], waiting: 0, offer: [] }, council: null });
  });

  it('cada carta dice para qué es, y lo que se elige llega como lo que es', () => {
    expect([{ upgrade: Upgrade.HeavyPulp }, { boon: Well }, { road: Biome.Ice }].map(orderOf)).toEqual([
      { t: 'upgrade', upgrade: Upgrade.HeavyPulp },
      { t: 'boon', boon: Well },
      { t: 'road', road: Biome.Ice },
    ]);
    expect(hands([Upgrade.HeavyPulp]).map(({ title, cards }) => [title, cards.map(({ id }) => id)])).toEqual([
      ['Para ti', [{ upgrade: Upgrade.HeavyPulp }]],
      ['Para el caparazón', [{ boon: DeepBarn }, { boon: Well }]],
    ]);
  });
});

describe('con un pozo', () => {
  function watering(boons: BoonId[]) {
    const w = new World(1),
      own = new OwnDeeds(),
      { x, y } = PLOTS[1];
    w.addPlayer(0);
    w.start();
    w.boons = boons;
    for (const i of [0, 1, 2, 3]) w.plots[i].stage = Stage.Dry;
    Object.assign(w.players.get(0)!.mover, { x, y });
    own.shell = computeShell(boons);
    const news = () => decodeSnapshot(encodeSnapshot(w));
    const events = own.interact(1, createMover(x, y), Crop.Corn, news());
    return { w, own, news, events };
  }

  it('se ve regar a las de al lado sin esperar al servidor, y no se repite cuando contesta', () => {
    const { w, own, news, events } = watering([Well]);
    expect(events.map(({ type, x }) => [type, x])).toEqual([
      [Ev.Water, PLOTS[1].x],
      [Ev.Spill, PLOTS[0].x],
      [Ev.Spill, PLOTS[2].x],
    ]);
    const { Dry, Growing } = Stage;
    expect([0, 1, 2, 3].map((i) => own.plot(i, 0)?.stage)).toEqual([Growing, Growing, Growing, undefined]);
    expect(own.farm!.plots[3].stage).toBe(Dry);
    w.applyInput(0, { seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: Btn.Interact, crop: Crop.Corn });
    const answer = news();
    expect(answer.players[0].deed).toBe(Deed.Water);
    expect(own.settle({ ...answer, ack: 1 }, answer.players[0])).toEqual([]);
    expect(cardOf(events[1]).clip).toBe('works.spring');
    // From then on, it is what everybody sees.
    expect([0, 1, 2].map((i) => own.plot(i, answer.tick))).toEqual([null, null, null]);
  });

  it('y sin él, solo la que se riega', () => {
    const { own, events } = watering([]);
    expect(events.map(({ type }) => type)).toEqual([Ev.Water]);
    expect(own.farm!.plots.slice(0, 4).filter(({ stage }) => stage === Stage.Growing)).toHaveLength(1);
  });
});

describe('lo que queda en el caparazón', () => {
  function shell(): { works: Works; scene: Scene; lit: number[]; look: (f?: Partial<FrameData>) => string[] } {
    const lit: number[] = [];
    const timeline = { ends: [6], loop: false, blow: 0 };
    const scene = {
      time: 10,
      layers: {},
      lights: { add: (_x: number, _y: number, { radius }: { radius: number }) => void lit.push(radius) },
      assets: { sprite: () => null, clip: (name: string) => ({ name, timeline }) },
    } as unknown as Scene;
    const works = new Works(scene);
    const empty = { tick: 2, enemies: new Map() };
    const look = (f: Partial<FrameData> = {}): string[] => {
      posed.length = lit.length = 0;
      works.draw({ a: empty, b: empty, t: 1, ...f } as unknown as FrameData);
      return posed.map(({ clip }) => clip);
    };
    return { works, scene, lit, look };
  }
  const all = [DeepBarn, StrongRoots, Compost, Well];

  it('al principio no hay nada, y lo que se elige se ve construir una vez', () => {
    const { works, scene, look } = shell();
    works.build(computeShell([]), false);
    expect(look()).toEqual([]);
    works.build(computeShell(all), true);
    expect(look()).toEqual(Object.values(WORKS).map(({ stages }) => stages[0].rises.clip));
    scene.time += 2;
    expect(look()).toEqual(Object.values(WORKS).map(({ stages }) => stages[0].stands.clip));
    // Something else is chosen: what was there already is not built again.
    works.build(computeShell([...all, DeepBarn]), true);
    expect(look()).toEqual(['works.barnWider', 'works.well', 'works.heap', 'works.bark']);
    works.build(computeShell([]), false);
    expect(look()).toEqual([]);
  });

  it('quien entra tarde lo encuentra hecho, y en el menú no está', () => {
    const { works, look } = shell();
    works.build(computeShell([DeepBarn, DeepBarn, DeepBarn]), false);
    expect(look()).toEqual(['works.barnFull']);
    posed.length = 0;
    works.draw(null);
    expect(posed).toEqual([]);
  });

  it('cada vez que se elige otra vez, lo construido crece', () => {
    const { works, scene, look } = shell();
    const chosen: BoonId[] = [];
    for (const id of [Well, Compost, StrongRoots])
      for (const { rises, stands } of Object.values(WORKS).find(
        ({ size }) => size(computeShell([id]), computeShell([])) > 0,
      )!.stages) {
        chosen.push(id);
        // Another list each time, as it comes from the server: what it gives is remembered for each one.
        works.build(computeShell([...chosen]), true);
        expect(look()).toContain(rises.clip);
        scene.time += 2;
        expect(look()).toContain(stands.clip);
      }
    expect(chosen).toHaveLength([Well, Compost, StrongRoots].flatMap((id) => BOONS[id].levels).length);
  });

  it('con cada nivel de los faroles vienen más luces', () => {
    const { works, scene, look } = shell();
    const levels = BOONS[LiveLanterns].levels.map((_, i) => Array.from({ length: i + 1 }, () => LiveLanterns));
    for (const [i, boons] of levels.entries()) {
      works.build(computeShell(boons), false);
      scene.time += 5;
      expect(new Set(look())).toEqual(new Set([SWARM.clips[i].clip]));
    }
  });

  it('los faroles se llenan uno a uno, alumbran también de día y rodean a los parásitos que frenan', () => {
    const { works, scene, lit, look } = shell();
    works.build(computeShell([LiveLanterns]), true);
    expect(look()).toEqual([SWARM.clips[0].clip]);
    scene.time += 5;
    expect(look()).toEqual(LANTERNS.map(() => SWARM.clips[0].clip));
    expect(lit).toHaveLength(LANTERNS.length);
    const [{ x, y }] = LANTERNS;
    const enemy = (id: number, kind: EnemyKind, away: number) => [id, { id, kind, x: x + away, y }] as const;
    const enemies = new Map([
      enemy(1, EnemyKind.Tick, LANTERN_REACH - 1),
      enemy(2, EnemyKind.Tick, LANTERN_REACH + 1),
      enemy(3, EnemyKind.Corn, 0),
    ]);
    const s = { tick: 2, enemies } as unknown as FrameData['a'];
    expect(look({ a: s, b: s }).filter((clip) => clip === SWARM.dazzled.clip)).toHaveLength(1);
    expect(posed.at(-1)).toMatchObject({ x: x + LANTERN_REACH - 1 });
    // One that the White Hunger has put out neither shines nor slows anybody down.
    works.dimmed = [0];
    const others = look({ a: s, b: s });
    expect(others).not.toContain(SWARM.dazzled.clip);
    expect(others).toHaveLength(LANTERNS.length - 1);
    works.dimmed = [];
    // One that has just come is not seen until the screen gets there.
    const before = { tick: 0, enemies: new Map() } as unknown as FrameData['a'];
    expect(look({ a: before, b: s, t: 0.5 })).not.toContain(SWARM.dazzled.clip);
    // In another game they are empty, and are filled again one by one.
    works.build(computeShell([]), false);
    expect(look()).toEqual([]);
    works.build(computeShell([LiveLanterns]), true);
    expect(look()).toEqual([SWARM.clips[0].clip]);
  });
});
