import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  atNightfall,
  BEAST,
  Crop,
  DAY_TICKS,
  DT,
  EnemyKind,
  Ev,
  NIGHT_TICKS,
  Leg,
  TICK_RATE,
  USUAL_SEEDS,
  Upgrade,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  Phase,
  type GameEvent,
} from '@ce/shared';
import { SCREEN_CARDS, type ScreenCard, type ScreenMoment } from '../src/entities/screen.ts';
import { CONTENT_NEWS, SAP_NEWS, newsOf, offerText, storeText } from '../src/alerts.ts';
import { Pixels, element, hudOn, painted } from './interface.ts';
import type { Standing } from '../src/upgrades.ts';

const heard = vi.hoisted((): string[] => []);
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: string) => void heard.push(cue) }));

const cards = SCREEN_CARDS as Record<ScreenMoment, ScreenCard>;
const before = { ...cards };
beforeEach(() => {
  heard.length = 0;
  // Each moment says its own name.
  for (const name of Object.keys(cards) as ScreenMoment[]) cards[name] = { sound: name as never };
  const page = new Map<string, ReturnType<typeof element>>();
  const querySelector = (sel: string) => page.get(sel) ?? page.set(sel, element()).get(sel);
  vi.stubGlobal('document', { querySelector, createElement: element, documentElement: element() });
  vi.stubGlobal('ImageData', Pixels);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('window', { setTimeout: () => 0 });
});
afterEach(() => {
  Object.assign(cards, before);
  vi.unstubAllGlobals();
});

const PICTURE = { width: 8, height: 8 };
function table(image: (clip: string) => unknown = () => PICTURE) {
  const hud = hudOn(image);
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const player = w.players.get(0)!;
  /** What is noticed after changing that. */
  const see = (change: () => void = () => {}, tight = false): string[] => {
    heard.length = 0;
    change();
    hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, '', tight, w.shell().barn, {
      stretch: w.stretch,
      lands: [],
      village: w.village,
      iced: w.iced,
      seeds: w.seeds,
    });
    return [...heard];
  };
  return { hud, w, player, see };
}

it('al entrar no ha cambiado nada, y lo que baja mucho se nota una vez', () => {
  const { w, player, see } = table();
  w.beastHp = 10;
  expect(see()).toEqual([]);
  expect(see(() => (w.beastHp = 200))).toEqual([]);
  expect(see(() => (w.beastHp = 20))).toEqual(['heartLow']);
  expect(see(() => (w.beastHp = 15))).toEqual([]);
  expect(see(() => (w.food = 10))).toEqual(['foodLow']);
  expect(see(() => (player.hp = 20))).toEqual(['hurt', 'lifeLow']);
  const low = (): boolean => document.querySelector('.bar.me')!.classList.contains('low');
  expect(low()).toBe(true);
  expect(see(() => (player.hp = 90))).toEqual([]);
  expect(low()).toBe(false);
});

it('la barra de la comida enseña qué da cada marca, y su flor se abre y se cierra con la bestia', () => {
  const { w, see } = table();
  const marks = ['#content', '#fast'].map((sel) => document.querySelector<HTMLElement>(sel)!);
  /** Whether each of the two flowers is open. */
  const on = () => marks.map(({ classList }) => classList.contains('on'));
  expect(marks.map(({ style }) => style.getPropertyValue('--at'))).toEqual(
    [BEAST.content, BEAST.wellFed].map((food) => String(food / BEAST.foodMax)),
  );
  expect(see()).toEqual([]);
  expect(on()).toEqual([true, false]);
  see(() => (w.food = BEAST.wellFed + 1));
  expect(on()).toEqual([true, true]);
  expect(see(() => Object.assign(w, { food: 40, content: false }))).toEqual(['discontent']);
  expect(on()).toEqual([false, false]);
  expect(see(() => (w.content = true))).toEqual(['content']);
  // Losing it is not explained in large letters: it is seen.
  expect(document.querySelector('#banner')!.textContent).toBe('');
  // It no longer matters once the game is over.
  expect(see(() => Object.assign(w, { content: false, phase: Phase.Lost }))).toEqual([]);
});

it('lo que se explica una vez espera a que no haya nada más urgente que leer', () => {
  const { hud } = table();
  const [banner, alarm] = ['#banner', '#alarm'].map((sel) => document.querySelector(sel)!);
  const says = (): string => (banner.classList.contains('show') ? banner.textContent : '');
  hud.banner('¡Calabaza despierta!');
  hud.tip(CONTENT_NEWS);
  expect(says()).toBe('¡Calabaza despierta!');
  hud.unsay('¡Calabaza despierta!');
  alarm.textContent = '¡Calabaza va al corazón! Acércate';
  hud.tip(CONTENT_NEWS);
  expect(says()).toBe('');
  alarm.textContent = '';
  hud.tip(CONTENT_NEWS);
  expect([says(), banner.classList.contains('tip')]).toEqual([CONTENT_NEWS, true]);
  // Whatever warns of something takes its place at once.
  hud.banner('¡Maíz despierta!');
  expect([says(), banner.classList.contains('tip')]).toEqual(['¡Maíz despierta!', false]);
  hud.unsay('¡Maíz despierta!');
  hud.tip(CONTENT_NEWS);
  expect(says()).toBe('');
});

const NOW = 'Se rehace si nadie la ataca';
it('lo que solo sirve en ese momento pasa delante de los avisos corrientes, pero no de un peligro ni de las letras grandes', () => {
  const { hud } = table();
  const [banner, alarm] = ['#banner', '#alarm'].map((sel) => document.querySelector(sel)!);
  const says = (): string => (banner.classList.contains('show') ? banner.textContent : '');
  hud.banner(...newsOf({ type: Ev.Awaken, x: 0, y: 0, a: Crop.Corn } as GameEvent, true, false)!);
  hud.tip(NOW, 4.5, true);
  expect(says()).toBe('¡Maíz despierta!');
  hud.banner('Vienen a por el calor de la bestia', 2.4, 'Noche 3');
  hud.tip(NOW, 4.5, true);
  expect(says()).toMatch(/Vienen/);
  hud.banner('¡Vuelve la Reina por la derecha!', 2);
  alarm.textContent = '¡Calabaza va al corazón! Acércate';
  hud.tip(NOW, 4.5, true);
  expect(says()).toBe('¡Vuelve la Reina por la derecha!');
  alarm.textContent = '';
  hud.tip(NOW, 4.5, true);
  expect(says()).toBe(NOW);
  // Something else takes its place before anybody can read it: it is told again.
  hud.banner('¡Nido abierto!', 2);
  hud.tip(NOW, 4.5, true);
  expect(says()).toBe(NOW);
  // And once read, never more.
  const later = performance.now() + 4000;
  vi.stubGlobal('performance', { now: () => later });
  hud.banner('¡Nido abierto!', 2);
  hud.tip(NOW, 4.5, true);
  expect(says()).toBe('¡Nido abierto!');
});

it('lo que se quita para decir algo que corre prisa se dice otra vez, y lo que ya se leyó no', () => {
  const isSaid = (read: boolean): boolean => {
    const { hud } = table();
    hud.tip(CONTENT_NEWS);
    // It goes away by itself, and what it said is still written there.
    if (read) hud.unsay(CONTENT_NEWS);
    hud.tip(NOW, 4.5, true);
    hud.unsay(NOW);
    hud.tip(CONTENT_NEWS);
    return document.querySelector('#banner')!.classList.contains('show');
  };
  expect([isSaid(true), isSaid(false)]).toEqual([false, true]);
});

it('la barra del viaje marca dónde estará la bestia cuando anochezca, y si para entonces habrá llegado', () => {
  const { w, see } = table();
  const line = () => document.querySelector<HTMLElement>('#route em')!.style.left;
  const arrives = () => document.querySelector('#route')!.classList.contains('arrives');
  const at = (part: number): string => `${Math.round(Math.min(1, part) * 200) / 2}%`;
  see(() => Object.assign(w, { food: 40, distance: 150 }));
  expect(line()).toBe(at((150 + 60) / BEAST.journey));
  expect(arrives()).toBe(false);
  // Only while it lasts.
  see(() => (w.haste = BEAST.hasteMax));
  expect(line()).toBe(at((150 + 60 + (BEAST.hasteMax * DT) / 4) / BEAST.journey));
  see(() => (w.food = 0));
  expect(line()).toBe('50%');
  see(() => Object.assign(w, { food: 40, haste: 0, distance: BEAST.journey - 61 }));
  expect(arrives()).toBe(false);
  see(() => (w.haste = sec(4)));
  expect(arrives()).toBe(false);
  see(() => (w.haste = BEAST.hasteMax));
  expect(line()).toBe('100%');
  expect(arrives()).toBe(true);
  // It eats for those who are there.
  const wellFed = (absent: boolean): string => {
    see(() => {
      for (const id of [1, 2, 3]) (w.players.get(id) ?? w.addPlayer(id)).absent = absent;
      Object.assign(w, { food: 100, haste: 0, distance: 150 });
    });
    return line();
  };
  expect([true, false].map(wellFed)).toEqual(
    [1, 4].map((there) => at(atNightfall(150, { food: 100, haste: 0, tearful: 0 }, there, DAY_TICKS) / BEAST.journey)),
  );
  expect(wellFed(true)).not.toBe(wellFed(false));
  see(() => (w.food = 40));
  // At night, the day that comes counts too.
  const halfway = (night: boolean, left: number): boolean => {
    const clock = (night ? NIGHT_TICKS : DAY_TICKS) / 2;
    see(() => Object.assign(w, { haste: 0, distance: BEAST.journey - left, night, clock }));
    return arrives();
  };
  expect([81, 83].map((left) => halfway(true, left))).toEqual([true, false]);
  expect([28, 31].map((left) => halfway(false, left))).toEqual([true, false]);
});

it('con la noche al borde de la llegada, la meta no parpadea y la luna no tiembla', () => {
  for (const { food, short } of [40, 95].flatMap((food) =>
    [-2, -1.5, -1, -0.5, 0, 0.5, 1].map((short) => ({ food, short })),
  )) {
    const { w, see } = table();
    Object.assign(w, { food, enemies: [] });
    // It arrives that much before or after the night.
    const there = atNightfall(0, { food, haste: 0, tearful: 0 }, 1, DAY_TICKS);
    w.distance = BEAST.journey - there - short;
    let changes = 0,
      moves = 0,
      last = { lit: false, line: '' };
    see();
    for (let i = 0; i < 40 * TICK_RATE; i += 2) {
      see(() => {
        w.step();
        w.step();
        w.enemies = [];
      });
      const now = {
        lit: document.querySelector('#route')!.classList.contains('arrives'),
        line: document.querySelector<HTMLElement>('#route em')!.style.left,
      };
      if (i > 0 && now.lit !== last.lit) changes++;
      if (i > 0 && now.line !== last.line) moves++;
      last = now;
    }
    expect(changes).toBeLessThanOrEqual(1);
    expect(moves).toBeLessThanOrEqual(1);
  }
});

it('una planta sin atender avisa una vez', () => {
  const { w, see } = table();
  see();
  const corn = w.spawnEnemy(EnemyKind.Corn, 200, 0)!;
  expect(see()).toEqual([]);
  expect(see(() => (corn.state = 'loose'))).toEqual(['alarm']);
  expect(see(() => w.spawnEnemy(EnemyKind.Corn, 200, 0))).toEqual([]);
  expect(see(() => (w.enemies.length = 0))).toEqual([]);
});

it('el almacén dice lo que entra y lo que sale', () => {
  const { w, see } = table();
  w.stock.splice(0, 3, 4, 3, 2);
  see();
  expect(see(() => w.stock[Crop.Chili]--)).toEqual(['spend']);
  expect(see(() => (w.stock[Crop.Chili] += 2))).toEqual(['gain']);
  expect(see()).toEqual([]);
});

it('una partida empieza con el almacén lleno y sin avisos: solo avisa, una vez, de lo que no cabe', () => {
  const { w, see } = table();
  const warns = (): boolean => document.querySelector('#store')!.classList.contains('full');
  expect(see()).toEqual([]);
  expect(warns()).toBe(false);
  const says = (): string => document.querySelector('#store')!.textContent;
  expect(says()).toBe(storeText(w.stock, w.shell().barn, false));
  expect(see(() => {}, true)).toEqual(['full']);
  expect(warns()).toBe(true);
  expect(says()).toBe(storeText(w.stock, w.shell().barn, true));
  expect(see(() => {}, true)).toEqual([]);
  expect(see()).toEqual([]);
  expect(warns()).toBe(false);
});

it('sabe hasta dónde llega cada parte de la interfaz cuando cambia lo que dice', () => {
  const { hud, w, see } = table();
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  const veiled = (): boolean => {
    hud.clear({ me: 0, x: 150, y: 10, b: decodeSnapshot(encodeSnapshot(w)) }, { x: 0, y: 0, scale: 1 });
    return document.querySelector('#hint')!.classList.contains('veiled');
  };
  w.enemies = [];
  see();
  expect(veiled()).toBe(false);
  hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, 'x'.repeat(16), false, w.shell().barn);
  expect(veiled()).toBe(true);
  hud.update(decodeSnapshot(encodeSnapshot(w)), 0, Crop.Corn, '', false, w.shell().barn);
  expect(veiled()).toBe(false);
});

it('lo que se explica en plena pelea deja ver lo que tiene detrás, también cuando un aviso sigue a otro', () => {
  const { hud, w } = table();
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  const banner = document.querySelector('#banner')!;
  const veiled = (): boolean => {
    hud.clear({ me: 0, x: 150, y: 10, b: decodeSnapshot(encodeSnapshot(w)) }, { x: 0, y: 0, scale: 1 });
    return banner.classList.contains('veiled');
  };
  w.enemies = [];
  hud.banner('corto');
  banner.getBoundingClientRect = () => ({ left: 0, top: 0, right: 40, bottom: 20 }) as DOMRect;
  expect(veiled()).toBe(false);
  banner.getBoundingClientRect = () => ({ left: 0, top: 0, right: 160, bottom: 20 }) as DOMRect;
  hud.banner('Las plantas despiertas dejan savia al morir');
  expect(veiled()).toBe(true);
});

it('mide otra vez el equipo cuando cambia, aunque el reloj diga siempre lo mismo', () => {
  const { hud, w, see } = table();
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 720);
  const trip = document.querySelector('#trip')!;
  const long = { left: 0, top: 0, right: 160, bottom: 20 };
  const veiled = (): boolean => {
    hud.clear({ me: 0, x: 150, y: 10, b: decodeSnapshot(encodeSnapshot(w)) }, { x: 0, y: 0, scale: 1 });
    return trip.classList.contains('veiled');
  };
  w.enemies = [];
  w.food = 0;
  see();
  expect(veiled()).toBe(false);
  hud.team([{ id: 0, name: 'Ana', online: false }], 1);
  trip.getBoundingClientRect = () => long as DOMRect;
  expect(veiled()).toBe(true);
});

it('perder la conexión y recuperarla se notan, y cambiar de aviso no', () => {
  const { hud } = table();
  hud.notice('');
  expect(heard).toEqual([]);
  hud.notice('Reconectando…');
  hud.notice('Sin conexión.');
  hud.notice('');
  expect(heard).toEqual(['offline', 'online']);
});

it('con la partida detenida un cartel no caduca: después dura lo que le quedaba', () => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  try {
    const { hud } = table();
    const shown = (): boolean => document.querySelector('#banner')!.classList.contains('show');
    hud.banner('Cae la noche 1', 2);
    vi.advanceTimersByTime(1500);
    hud.hold(true);
    vi.advanceTimersByTime(60_000);
    expect(shown()).toBe(true);
    hud.hold(false);
    vi.advanceTimersByTime(499);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(shown()).toBe(false);
    // One that had already gone does not come back, nor makes the next one shorter.
    hud.hold(true);
    hud.hold(false);
    hud.banner('Amanece', 2);
    vi.advanceTimersByTime(1999);
    expect(shown()).toBe(true);
    // Only what it says now can be taken back.
    hud.unsay('Cae la noche 1');
    expect(shown()).toBe(true);
    hud.unsay('Amanece');
    expect(shown()).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

it('una savia más y una mejora que espera se notan al llegar, y la que ya esperaba al entrar, una vez', () => {
  const { hud, w, see } = table();
  const says = (): string => document.querySelector('#banner')!.textContent;
  const hears = (standing: Partial<Standing>): string[] => {
    heard.length = 0;
    hud.sap({ sap: 0, waiting: 0, taken: [], offer: [], ...standing });
    return [...heard];
  };
  const row = document.querySelector('#sap') as HTMLElement;
  // Whoever comes in halfway is told, with where it comes from.
  expect(hears({ sap: 5, waiting: 1 })).toEqual(['offer', 'banner']);
  expect(says()).toBe(offerText(true));
  expect(hears({ sap: 5, waiting: 1 })).toEqual([]);
  expect([row.hidden, row.classList.contains('waits')]).toEqual([false, true]);
  expect(hears({ sap: 5, waiting: 0 })).toEqual([]);
  expect(row.classList.contains('waits')).toBe(false);
  expect(document.querySelector('#sapText')!.textContent).toBe('Savia 5/9');
  expect(hears({ sap: 6, waiting: 0 })).toEqual(['sap']);
  expect(hears({ sap: 9, waiting: 1 })).toEqual(['offer', 'banner', 'sap']);
  expect(says()).toBe(offerText(false));
  // There is nothing left to choose: it is no longer news.
  expect(hears({ sap: 10, waiting: 0 })).toEqual([]);
  // The next game: only its first one tells what it is for.
  expect(hears({ sap: 0 })).toEqual([]);
  expect(row.hidden).toBe(true);
  expect(hears({ sap: 1 })).toEqual(['sap', 'banner']);
  expect(says()).toBe(SAP_NEWS);
  expect(hears({ sap: 2, waiting: 1 })).toEqual(['offer', 'banner', 'sap']);
  expect(hears({ sap: 3 })).toEqual(['sap']);
  // While the forest comes back there is only that to see, and its corner says it.
  see(() => Object.assign(w, { leg: Leg.Return, night: true }));
  expect(hears({ sap: 5, waiting: 1 })).toEqual(['offer', 'sap']);
  see(() => w.spawnEnemy(EnemyKind.LastQueen, 300, 0));
  expect(hears({ sap: 9, waiting: 2 })).toEqual(['offer', 'banner', 'sap']);
});

it('si la primera savia llega de golpe con una mejora, el cartel dice también de dónde sale, y da más tiempo a leerlo', () => {
  const { hud } = table();
  let lasts = 0;
  vi.stubGlobal('window', { setTimeout: (_: unknown, ms: number) => (lasts = ms) });
  const says = (standing: Partial<Standing>): [string, number] => {
    hud.sap({ sap: 0, waiting: 0, taken: [], offer: [], ...standing });
    return [document.querySelector('#banner')!.textContent, lasts];
  };
  says({});
  // Two plants died in the same tick.
  expect(says({ sap: 2, waiting: 1 })).toEqual([offerText(true), 5000]);
  says({ sap: 2 });
  expect(says({ sap: 5, waiting: 1 })).toEqual([offerText(false), 2400]);
  // The next game.
  says({});
  expect(says({ sap: 2, waiting: 1 })).toEqual([offerText(true), 5000]);
});

it('quien entra con las suyas ya elegidas no recibe ningún aviso, y con la primera savia, para qué sirve', () => {
  for (const [sap, banner] of [
    [5, []],
    [1, ['banner']],
  ] as const) {
    heard.length = 0;
    table().hud.sap({ sap, waiting: 0, taken: [], offer: [] });
    expect([sap, heard]).toEqual([sap, banner]);
  }
});

it('el dibujo de una mejora que aún no ha llegado se pinta cuando llega', () => {
  let arrived = false;
  const { hud, see } = table(() => (arrived ? PICTURE : null));
  hud.sap({ sap: 2, waiting: 0, taken: [Upgrade.LongEmber], offer: [] });
  painted.length = 0;
  see();
  expect(painted).toEqual([]);
  arrived = true;
  see();
  // Those of the crops and the heart too, which here have not arrived either.
  expect(painted).toHaveLength(USUAL_SEEDS.length + 2);
  see();
  expect(painted).toHaveLength(USUAL_SEEDS.length + 2);
});

it('la barra del viaje enseña en el paso lo que falta para la última noche, y en ella, para ganar', () => {
  const { w, see } = table();
  const route = document.querySelector<HTMLElement>('#route')!,
    fill = document.querySelector<HTMLElement>('#route i')!;
  const seen = (change: object): unknown[] => {
    const noticed = see(() => Object.assign(w, change)).filter((name) => name === 'leg');
    const goal = ['pass', 'last', 'stop', 'won'].find((name) => route.classList.contains(name));
    return [goal, fill.style.clipPath, noticed.length];
  };
  /** What is still to be walked, in %. */
  const leaves = (part: number): string => `inset(0 ${part}% 0 0)`;
  expect(seen({ distance: BEAST.journey / 2 })).toEqual([undefined, leaves(50), 0]);
  const there = { distance: BEAST.journey, leg: Leg.Pass };
  expect(seen({ ...there, clock: DAY_TICKS / 4 })).toEqual(['pass', leaves(75), 1]);
  // That night is not the last one: what is left has not started.
  expect(seen({ night: true, clock: NIGHT_TICKS / 2 })).toEqual(['pass', leaves(100), 0]);
  expect(seen({ leg: Leg.LastNight, stretch: 2 })).toEqual(['last', leaves(50), 1]);
  const stop = { leg: Leg.Village, stretch: 0, night: false };
  expect(seen({ ...stop, clock: DAY_TICKS / 2 })).toEqual(['stop', leaves(50), 1]);
  expect(seen({ leg: Leg.LastNight, stretch: 2, night: true, clock: NIGHT_TICKS / 2 })).toEqual([
    'last',
    leaves(50),
    1,
  ]);
  expect(document.querySelector('#clock')!.textContent).toMatch(/^Última noche · ganas en \d+s$/);
  expect(seen({ phase: Phase.Won, clock: 0 })).toEqual(['won', leaves(0), 1]);
  // Nobody has to feed it any more.
  expect(see(() => (w.food = 5))).not.toContain('foodLow');
  // Another game.
  expect(seen({ phase: Phase.Playing, leg: Leg.Road, night: false, distance: 0 })).toEqual([undefined, leaves(100), 0]);
});

it('al irse del pueblo todos se duermen, salvo si justo entonces muere la bestia: hay que ver el final', () => {
  const { w, see } = table();
  const asleep = (): boolean => document.querySelector('#asleep')!.classList.contains('on');
  see(() => Object.assign(w, { leg: Leg.Village, clock: DAY_TICKS - sec(3) }));
  expect(asleep()).toBe(false);
  see(() => (w.clock = DAY_TICKS - sec(0.5)));
  expect(asleep()).toBe(true);
  see(() => (w.phase = Phase.Lost));
  expect(asleep()).toBe(false);
});
