import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  Biome,
  BUILDINGS,
  Building,
  Crop,
  DAY_TICKS,
  EnemyKind,
  Leg,
  Phase,
  RUINS,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type BiomeId,
  type Snapshot,
  type Village,
} from '@ce/shared';
import { MAP, journey, landAt, villageAt, walked } from '../src/growth/journey.ts';
import { growAll } from '../src/growth/living.ts';
import { JourneyMap } from '../src/growth/map.ts';
import { ALL, recall } from '../src/learnt.ts';
import type { Growth } from '../src/growth/brush.ts';
import { Fake } from './fake.ts';
import { Pixels, hudOn } from './interface.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

const LANDS = [Biome.Forest, Biome.Ice, Biome.Volcano];
const page = new Map<string, Fake>();
const at = (sel: string): Fake => page.get(sel) ?? page.set(sel, new Fake()).get(sel)!;
let calm: boolean;
beforeEach(() => {
  vi.useFakeTimers();
  page.clear();
  calm = false;
  recall(ALL);
  vi.stubGlobal('document', {
    querySelector: at,
    createElement: (tag: string) => new Fake(tag),
    documentElement: new Fake(),
    body: new Fake(),
  });
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('matchMedia', () => ({ matches: calm }));
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => '2px' }));
});
afterEach(() => {
  growAll(9);
  growAll(9);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Which columns of two maps are not the same. */
function changed(a: Growth, b: Growth): { from: number; to: number } | null {
  const columns = Array.from(a.pixels.keys())
    .filter((i) => a.pixels[i] !== b.pixels[i])
    .map((i) => i % a.width);
  return columns.length === 0 ? null : { from: Math.min(...columns), to: Math.max(...columns) };
}

it('de cada tierra solo cambia quien guardaba su paso, y solo cuando ha caído', () => {
  const maps = [0, 1, 2, 3].map((beaten) => journey(LANDS, beaten, 'ruins'));
  for (const i of LANDS.keys()) {
    const { from, to } = changed(maps[i], maps[i + 1])!;
    expect(from).toBeGreaterThan(landAt(i));
    expect(to).toBeLessThan(landAt(i) + MAP.apart / 2);
  }
});

it('los pueblos se ven en ruinas, a medias o en pie, y el resto igual', () => {
  const [ruins, half, whole] = (['ruins', 'half', 'whole'] as const).map((rebuilt) =>
    journey([Biome.Ice, Biome.Ice], 0, rebuilt),
  );
  for (const [a, b] of [
    [ruins, half],
    [half, whole],
  ]) {
    const { from, to } = changed(a, b)!;
    expect(from).toBeGreaterThan(villageAt(0) - 12);
    expect(to).toBeLessThan(villageAt(0) + 12);
  }
});

it('florece lo andado y nada más: lo de antes ya lo estaba, y lo demás sale según pasa', () => {
  const [from, to] = [landAt(0), landAt(1)];
  const { births, width } = walked(to, from);
  const born = new Map<number, number>();
  births.forEach((birth, i) => {
    if (birth > 0) born.set(i % width, birth);
  });
  expect(Math.max(...born.keys())).toBeLessThan(to + 5);
  expect([...born].filter(([x]) => x < from - 5).every(([, birth]) => birth === 1)).toBe(true);
  const fresh = [...born].filter(([x]) => x > from + 5).toSorted(([a], [b]) => a - b);
  expect(fresh.length).toBeGreaterThan(20);
  // Nobody comes out much sooner than whoever is before it.
  expect(fresh.every(([, birth], i) => i === 0 || birth >= fresh[i - 1][1])).toBe(true);
});

interface Where {
  lands: readonly BiomeId[];
  stretch: number;
  village: Village;
  leg: Leg;
  progress: number;
  clock: number;
}
const where = (more: Partial<Where> = {}): Where & Pick<Snapshot, 'phase'> => ({
  phase: more.stretch === LANDS.length ? Phase.Won : Phase.Playing,
  lands: LANDS,
  stretch: 1,
  village: RUINS,
  leg: Leg.Road,
  progress: 0,
  clock: 0,
  ...more,
});
/** The map of the pause, or the one that comes out over the game, and where the beast is on it. */
function mapped() {
  const box = new Fake(),
    one = new JourneyMap(box as unknown as HTMLElement),
    other = new JourneyMap(new Fake() as unknown as HTMLElement);
  const map = {
    show(at: ReturnType<typeof where>): void {
      other.see(at, at);
      other.copy(box as unknown as HTMLElement);
    },
    /** What comes in every frame to the one that is copied. */
    late: (at: ReturnType<typeof where>): void => other.see(at, at),
    /** What comes in every frame. */
    see: (at: ReturnType<typeof where>): void => one.see(at, at),
    cross(at: ReturnType<typeof where>): boolean {
      one.see(at, at);
      return one.cross();
    },
  };
  const beast = (): number => {
    const one = box.children.find(({ tag }) => tag === 'u')!;
    return Number(one.values.get('--at'));
  };
  const names = (): [name: string, here: boolean][] =>
    box.children
      .find(({ tag }) => tag === 'ol')!
      .children.map((name) => [name.textContent, name.classList.contains('here')]);
  const places = (): number[] =>
    box.children.find(({ tag }) => tag === 'ol')!.children.map(({ values }) => Number(values.get('--at')));
  return { box, map, beast, names, places };
}

it('dice cada tierra y en cuál están; en el pueblo, en ninguna', () => {
  const { box, map, names, places } = mapped();
  map.show(where());
  expect(places()).toEqual([0, 1, 2].map(landAt));
  // And the beast is seen on it.
  expect(box.children.find(({ tag }) => tag === 'u')!.children).toHaveLength(1);
  expect(names()).toEqual([
    ['Bosque', false],
    ['Tierras heladas', true],
    ['Volcán', false],
  ]);
  map.show(where({ stretch: 0, leg: Leg.Village }));
  expect(names().filter(([, here]) => here)).toEqual([]);
});

it('la bestia avanza por el mapa como en el viaje, y acaba al final de la raíz', () => {
  const { map, beast } = mapped();
  const way: Partial<Where>[] = [
    { stretch: 0, progress: 0 },
    { stretch: 0, progress: 0.5 },
    { stretch: 0, progress: 1, leg: Leg.LastNight },
    { stretch: 0, progress: 1, leg: Leg.Village },
    { stretch: 1, progress: 0 },
    { stretch: 2, progress: 1 },
    { stretch: 3, progress: 1 },
  ];
  const seen = way.map((more) => {
    map.show(where(more));
    return beast();
  });
  expect(seen).toEqual(seen.toSorted((a, b) => a - b));
  expect(new Set(seen).size).toBe(way.length);
  expect(seen[3]).toBe(villageAt(0));
});

it('antes de saber qué tierras son no hay mapa, tampoco donde taparía lo que se lee en las esquinas', () => {
  const { box, map } = mapped();
  expect(map.cross(where({ lands: [] }))).toBe(false);
  map.show(where({ lands: [] }));
  // Two pixels of the page for each one of its own, and 205 in each corner.
  vi.stubGlobal('innerWidth', MAP.width * 2 + 2 * 205 - 1);
  expect(map.cross(where())).toBe(false);
  expect([box.children.length, box.classList.contains('show')]).toEqual([0, false]);
  vi.stubGlobal('innerWidth', MAP.width * 2 + 2 * 205);
  expect(map.cross(where())).toBe(true);
  expect(box.classList.contains('show')).toBe(true);
});

it('en la primera etapa no sale si aún no se sabe nada, que es cuando la bestia pide lo primero', () => {
  const { map } = mapped();
  const comes = (stretch: number): boolean => map.cross(where({ stretch }));
  recall('');
  expect([0, 1].map(comes)).toEqual([false, true]);
  recall('feed');
  expect(comes(0)).toBe(true);
});

it('no sale si la noche lo pillaría puesto: se va antes de que crezca la primera letra', () => {
  const { box, map } = mapped();
  const before = (seconds: number): Partial<Where> => ({ clock: 1 - (seconds * TICK_RATE) / DAY_TICKS });
  map.cross(where());
  let lasts = 0;
  for (; box.classList.contains('show'); lasts += 0.1) vi.advanceTimersByTime(100);
  // What it takes to go is not in that.
  const needs = lasts + 0.4;
  expect(map.cross(where(before(needs)))).toBe(false);
  expect(map.cross(where(before(needs + 1)))).toBe(true);
  // At the village nothing comes when its time is over.
  expect(map.cross(where({ leg: Leg.Village, ...before(1) }))).toBe(true);
});

it('la bestia llega andando desde donde estaba, y con menos movimiento ya está allí', () => {
  const { box, map, beast } = mapped();
  const walks = (more: Partial<Where>): string | null => {
    const u = box.children.find(({ tag }) => tag === 'u');
    if (u) u.animated.length = 0;
    map.cross(where(more));
    const [frames] = box.children.find(({ tag }) => tag === 'u')!.animated;
    return frames ? String(frames[0].translate) : null;
  };
  const back = (from: number): string => `calc(${from - beast()} * var(--px)) 0`;
  expect(walks({ stretch: 1 })).toBe(back(villageAt(0)));
  expect(walks({ stretch: 1, leg: Leg.Village })).toBe(back(landAt(1) + 6));
  expect(beast()).toBe(villageAt(1));
  calm = true;
  expect(walks({ stretch: 2 })).toBeNull();
});

it('crece cuando se ha ido lo de antes, la bestia anda y florece lo que deja atrás; al irse, vuelve por donde vino', () => {
  const { box, map } = mapped();
  map.cross(where());
  const [land, flowers] = box.children;
  const seen = (one: Fake): number => one.painted.at(-1)!;
  const old = seen(flowers);
  growAll(0.4);
  expect([seen(land), seen(flowers)]).toEqual([0, old]);
  growAll(0.45);
  growAll(0.45);
  const whole = seen(land);
  expect(whole).toBeGreaterThan(1000);
  for (let i = 0; i < 40; i++) growAll(0.1);
  expect(seen(land)).toBe(whole);
  expect(seen(flowers)).toBeGreaterThan(old);
  vi.advanceTimersByTime(6900);
  growAll(0.2);
  growAll(0.2);
  expect(seen(land)).toBeLessThan(whole);
});

it('si se vota otro orden mientras se mira, crece el nuevo con la bestia donde estaba, y dura lo que uno entero', () => {
  const { box, map, beast, names } = mapped();
  const voted = (...lands: BiomeId[]) => where({ stretch: 0, leg: Leg.Village, lands });
  const [forest, ice, volcano] = LANDS;
  map.cross(voted(forest, ice, volcano));
  const [before, flowers] = box.children;
  vi.advanceTimersByTime(5000);
  // The same news again changes nothing.
  map.see(voted(forest, ice, volcano));
  expect(box.children[0]).toBe(before);
  map.see(voted(forest, volcano, ice));
  expect(names().map(([name]) => name)).toEqual(['Bosque', 'Volcán', 'Tierras heladas']);
  expect([box.children[0] === before, box.children[1] === flowers, beast()]).toEqual([false, true, villageAt(0)]);
  growAll(1);
  expect(box.children[0].painted.at(-1)).toBeGreaterThan(1000);
  vi.advanceTimersByTime(5000);
  expect(box.classList.contains('show')).toBe(true);
  vi.advanceTimersByTime(2000);
  expect(box.classList.contains('show')).toBe(false);
  // Once it has gone, it does not come back on its own.
  const last = box.children[0];
  map.see(voted(forest, ice, volcano));
  expect(box.children[0]).toBe(last);
  // It goes back where it came from, and the next one comes out with the last order: the news has nothing to add.
  const whole = last.painted.at(-1)!;
  growAll(0.2);
  growAll(0.2);
  expect(last.painted.at(-1)).toBeLessThan(whole);
  map.cross(voted(forest, ice, volcano));
  const [next] = box.children;
  map.see(voted(forest, ice, volcano));
  expect(box.children[0]).toBe(next);
});

it('el de la pausa sigue lo que se vota con ella abierta, y nada más', () => {
  const { box, map, names } = mapped();
  const voted = (...lands: BiomeId[]) => where({ stretch: 0, leg: Leg.Village, lands });
  const [forest, ice, volcano] = LANDS;
  const first = voted(forest, ice, volcano);
  map.show(first);
  const [before] = box.children;
  map.late(first);
  expect(box.children[0]).toBe(before);
  map.late(voted(forest, volcano, ice));
  expect(names().map(([name]) => name)).toEqual(['Bosque', 'Volcán', 'Tierras heladas']);
});

it('el pueblo del mapa es el que ha levantado el equipo', () => {
  const painted = (village: Village): Growth => {
    const { box, map } = mapped();
    map.show(where({ village }));
    return box.children[0].painted[0] as unknown as Growth;
  };
  const level = (n: number): Village => ({
    ...RUINS,
    works: { [Building.Granary]: { level: n, given: [], relic: false } },
  });
  const all = Object.entries(BUILDINGS).map(([id, { levels }]) => [
    id,
    { level: levels.length, given: [], relic: false },
  ]);
  const whole: Village = { ...RUINS, works: Object.fromEntries(all) };
  expect(new Set([painted(RUINS), painted(level(0)), painted(level(1)), painted(whole)]).size).toBe(3);
  // With one of them still to be raised, it is not whole.
  expect(painted(level(3))).toBe(painted(level(1)));
});

/** The interface over a game. `see`: whether the map is over it after the next news. */
function table() {
  const hud = hudOn();
  hud.map = new JourneyMap(at('#journey') as unknown as HTMLElement);
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  const isOut = (): boolean => at('#journey').classList.contains('show');
  const see = (): boolean => {
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, '', false, w.shell().barn, {
      lands: LANDS,
      stretch: w.stretch,
      village: w.village,
      iced: w.iced,
      seeds: w.seeds,
    });
    return isOut();
  };
  const alarm = (): void => {
    w.spawnEnemy(EnemyKind.Corn, 60, 0)!.state = 'loose';
  };
  /** The land is said, and then nothing more is. */
  const tell = (): void => {
    hud.banner('Etapa 1 de 3', 5, 'Bosque', true);
    vi.advanceTimersByTime(5000);
  };
  return { hud, w, see, isOut, alarm, tell };
}

it('el mapa sale cuando se va lo que se dice de la tierra, una vez, y se va solo', () => {
  const { hud, see, isOut } = table();
  hud.banner('Etapa 1 de 3', 5, 'Bosque', true);
  expect(see()).toBe(false);
  vi.advanceTimersByTime(4999);
  expect(see()).toBe(false);
  vi.advanceTimersByTime(1);
  expect(see()).toBe(true);
  vi.advanceTimersByTime(6899);
  expect([see(), hud.map!.isOut]).toEqual([true, true]);
  vi.advanceTimersByTime(1);
  expect([isOut(), hud.map!.isOut]).toEqual([false, false]);
  expect(see()).toBe(false);
  hud.banner('Último maíz', 1);
  vi.advanceTimersByTime(1000);
  expect(see()).toBe(false);
});

it.each<[string, (t: ReturnType<typeof table>) => void]>([
  ['otra cosa que decir', ({ hud }) => hud.banner('Vienen a por el calor de la bestia', 3, 'Noche 1')],
  ['la pausa', ({ hud }) => hud.hold(true)],
  ['otra partida', ({ hud }) => hud.begin()],
  [
    'una alarma',
    ({ alarm, see }) => {
      alarm();
      see();
    },
  ],
  [
    'el final',
    ({ w, see }) => {
      w.phase = Phase.Lost;
      see();
    },
  ],
])('el mapa deja sitio a %s, y no vuelve', (_, happens) => {
  const t = table();
  t.tell();
  expect(t.see()).toBe(true);
  happens(t);
  expect(t.isOut()).toBe(false);
  t.hud.hold(false);
  vi.advanceTimersByTime(9000);
  t.w.enemies = [];
  t.w.phase = Phase.Playing;
  expect(t.see()).toBe(false);
});

it('con una alarma espera a que acabe, y otra partida no enseña el de la anterior', () => {
  const { hud, w, see, alarm, tell } = table();
  tell();
  alarm();
  expect(see()).toBe(false);
  w.enemies = [];
  expect(see()).toBe(true);
  tell();
  hud.begin();
  expect(see()).toBe(false);
});

// Who comes in, or loads the page again, is told of the land where the fight is.
it.each<[string, Leg, boolean, boolean]>([
  ['de día por el camino', Leg.Road, false, true],
  ['bajando al pueblo', Leg.Descent, false, true],
  ['en el pueblo', Leg.Village, false, true],
  ['de noche por el camino', Leg.Road, true, false],
  ['en el paso, antes de la última noche', Leg.Pass, false, false],
  ['en la última noche', Leg.LastNight, true, false],
  ['cuando vuelve la Reina', Leg.Return, true, false],
])('quien entra %s', (_, leg, night, comes) => {
  const { hud, w, see, alarm, tell } = table();
  Object.assign(w, { leg, night });
  tell();
  expect(see()).toBe(comes);
  if (comes) return;
  expect(hud.advise('Dispárale al cuello')).toBe(true);
  // Not when it dawns either, and in the pause as always.
  vi.advanceTimersByTime(9000);
  Object.assign(w, { leg: Leg.Road, night: false });
  expect(see()).toBe(false);
  hud.map!.copy(at('#pauseMap') as unknown as HTMLElement);
  expect(at('#pauseMap').classList.contains('show')).toBe(true);
  // With an alarm in the middle, the same.
  Object.assign(w, { leg, night });
  tell();
  alarm();
  see();
  w.enemies = [];
  Object.assign(w, { leg: Leg.Road, night: false });
  expect(see()).toBe(false);
});

it('mientras se ve no se dice nada que pueda esperar; donde no cabe, no quita el sitio a nadie', () => {
  const { hud, see, tell } = table();
  tell();
  expect([see(), hud.advise('Alba ya le da de comer')]).toEqual([true, false]);
  vi.stubGlobal('innerWidth', 700);
  tell();
  expect([see(), hud.advise('Alba ya le da de comer')]).toEqual([false, true]);
});

it('lo que falta por decir espera a que acabe lo que se dice, y pasa antes que el mapa', () => {
  const { hud, see } = table();
  hud.banner('Etapa 1 de 3', 5, 'Bosque', true);
  hud.untold = 'Hay una versión nueva del juego';
  see();
  expect(at('#banner').textContent).toContain('Etapa 1 de 3');
  vi.advanceTimersByTime(5000);
  expect(see()).toBe(false);
  expect([at('#banner').textContent, hud.untold]).toEqual(['Hay una versión nueva del juego', '']);
  vi.advanceTimersByTime(7999);
  expect(see()).toBe(false);
  vi.advanceTimersByTime(1);
  expect(see()).toBe(true);
});

it('lo que falta por decir se dice otra vez si algo lo quita antes de que dé tiempo a leerlo', () => {
  const { hud, see } = table(),
    newer = 'Hay una versión nueva del juego';
  const said = (): string | null => {
    see();
    return at('#banner').textContent;
  };
  hud.untold = newer;
  expect(said()).toBe(newer);
  vi.advanceTimersByTime(1000);
  hud.banner('Vienen a por el calor de la bestia', 2);
  expect(said()).toBe('Vienen a por el calor de la bestia');
  vi.advanceTimersByTime(2000);
  expect(said()).toBe(newer);
  // Another game.
  hud.begin();
  expect(said()).toBe(newer);
  // It has been read.
  vi.advanceTimersByTime(5000);
  hud.banner('¡Maíz despierta!', 2);
  vi.advanceTimersByTime(2000);
  expect([said(), hud.untold]).toEqual(['¡Maíz despierta!', '']);
});
