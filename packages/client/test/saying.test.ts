import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  Biome,
  Crop,
  EnemyKind,
  Leg,
  Phase,
  World,
  decodeSnapshot,
  encodeSnapshot,
  Ev,
  type GameEvent,
  sec,
} from '@ce/shared';
import { CONTENT_NEWS, newsOf } from '../src/alerts.ts';
import { growAll } from '../src/growth/living.ts';
import { JourneyMap } from '../src/growth/map.ts';
import { ALL, recall } from '../src/learnt.ts';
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

const NOW = 'Se rehace si nadie la ataca',
  AWAKES = newsOf({ type: Ev.Awaken, x: 0, y: 0, a: Crop.Corn } as GameEvent, true, false)!;
/** What each thing that is said takes to go, in ms: until then, nothing else comes in. */
const GOES = 400;
/** The interface over a game. `see`: whether the map is over it after the next news. */
function table() {
  const hud = hudOn();
  hud.says.map = new JourneyMap(at('#journey') as unknown as HTMLElement);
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
    vi.advanceTimersByTime(5000 + GOES);
  };
  return { hud, w, see, isOut, alarm, tell };
}

it('el mapa sale cuando se va lo que se dice de la tierra, una vez, y se va solo', () => {
  const { hud, see, isOut } = table();
  hud.banner('Etapa 1 de 3', 5, 'Bosque', true);
  expect(see()).toBe(false);
  vi.advanceTimersByTime(5000 + GOES - 1);
  expect([see(), at('#title').classList.contains('show')]).toEqual([false, false]);
  vi.advanceTimersByTime(1);
  expect(see()).toBe(true);
  vi.advanceTimersByTime(6499);
  expect([see(), hud.says.map!.isOut]).toEqual([true, true]);
  vi.advanceTimersByTime(1);
  expect([isOut(), hud.says.map!.isOut]).toEqual([false, false]);
  expect(see()).toBe(false);
  hud.banner('Último maíz', 1);
  vi.advanceTimersByTime(1000);
  expect(see()).toBe(false);
});

it.each<[string, (t: ReturnType<typeof table>) => void]>([
  [
    'otra cosa que decir, cuando la bestia ha llegado a su sitio',
    ({ hud, isOut }) => {
      hud.banner('Vienen por el calor de la bestia', 3, 'Noche 1');
      vi.advanceTimersByTime(3499);
      expect(isOut()).toBe(true);
      vi.advanceTimersByTime(1);
    },
  ],
  ['un peligro, en el acto', ({ hud }) => hud.banner(...AWAKES)],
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
  hud.says.wait(false);
  expect(see()).toBe(false);
});

it('no tapa lo que alguien levanta en el pueblo: se aparta, y sale entero cuando acaba', () => {
  const { hud, w, see, tell } = table();
  Object.assign(w, { leg: Leg.Village, night: false });
  const give = (type: number = Ev.Give): void => hud.tell(type);
  const wait = (seconds: number): void => {
    w.tick += sec(seconds);
    vi.advanceTimersByTime(seconds * 1000);
  };
  give();
  tell();
  expect(see()).toBe(false);
  hud.tell(Ev.Dawn);
  wait(4);
  expect(see()).toBe(true);
  wait(1);
  give(Ev.Relic);
  expect(see()).toBe(false);
  // That completes it.
  give(Ev.Built);
  expect(see()).toBe(false);
  wait(3.9);
  expect(see()).toBe(false);
  wait(0.2);
  expect(see()).toBe(true);
  // By then it has been seen.
  wait(5);
  give();
  expect(see()).toBe(false);
  wait(9);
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
  hud.says.map!.copy(at('#pauseMap') as unknown as HTMLElement);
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
  vi.advanceTimersByTime(4000);
  expect([see(), hud.advise('Alba ya le da de comer')]).toEqual([false, true]);
});

it('lo que falta por decir espera a que acabe lo que se dice, y pasa antes que el mapa', () => {
  const { hud, see } = table();
  hud.banner('Etapa 1 de 3', 5, 'Bosque', true);
  hud.says.untold = 'Hay una versión nueva del juego';
  see();
  expect(at('#banner').textContent).toContain('Etapa 1 de 3');
  vi.advanceTimersByTime(5000 + GOES);
  expect(see()).toBe(false);
  expect([at('#banner').textContent, hud.says.untold]).toEqual(['Hay una versión nueva del juego', '']);
  vi.advanceTimersByTime(8000 + GOES - 1);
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
  hud.says.untold = newer;
  expect(said()).toBe(newer);
  vi.advanceTimersByTime(1000);
  hud.banner('Vienen por el calor de la bestia', 2);
  vi.advanceTimersByTime(GOES);
  expect(said()).toBe('Vienen por el calor de la bestia');
  vi.advanceTimersByTime(2000 + GOES);
  expect(said()).toBe(newer);
  // Another game.
  hud.begin();
  hud.says.wait(false);
  expect(said()).toBe(newer);
  // It has been read.
  vi.advanceTimersByTime(5000);
  hud.banner('¡Maíz despierta!', 2);
  vi.advanceTimersByTime(2000 + 2 * GOES);
  expect([said(), hud.says.untold]).toEqual(['¡Maíz despierta!', '']);
});

/** What the banner says now, and a plant that goes for the heart or none. */
function room() {
  const { hud, w, see } = table(),
    banner = at('#banner');
  return {
    hud,
    banner,
    says: (): string => (banner.classList.contains('show') ? banner.textContent : ''),
    alarm: (on: boolean): void => {
      w.enemies = [];
      if (on) w.spawnEnemy(EnemyKind.Pumpkin, 60, 0)!.state = 'loose';
      see();
    },
  };
}

it('lo que se explica una vez espera a que no haya nada más urgente que leer', () => {
  const { hud, banner, says, alarm } = room();
  hud.banner('¡Nido abierto!');
  hud.tip(CONTENT_NEWS);
  expect(says()).toBe('¡Nido abierto!');
  hud.unsay('¡Nido abierto!');
  vi.advanceTimersByTime(GOES);
  alarm(true);
  hud.tip(CONTENT_NEWS);
  expect(says()).toBe('');
  alarm(false);
  hud.tip(CONTENT_NEWS);
  expect([says(), banner.classList.contains('tip')]).toEqual([CONTENT_NEWS, true]);
  // Whatever warns of something takes its place at once.
  hud.banner(...AWAKES);
  expect([says(), banner.classList.contains('tip')]).toEqual(['¡Maíz despierta!', false]);
  hud.unsay('¡Maíz despierta!');
  vi.advanceTimersByTime(GOES);
  hud.tip(CONTENT_NEWS);
  expect(says()).toBe('');
});

it('nada entra hasta que se ha ido lo anterior, y solo un peligro pasa delante, aunque haya letras grandes', () => {
  const { hud, says } = room();
  hud.banner('Vienen por el calor de la bestia', 5, 'Noche 3');
  vi.advanceTimersByTime(1000);
  hud.banner('¡Nido abierto!', 2);
  hud.banner('¡Un bancal más!', 2);
  // The largest letters are seen for long enough, and then leave their place to the last news, and not to all of them.
  vi.advanceTimersByTime(1399);
  expect(says()).toMatch(/Vienen/);
  vi.advanceTimersByTime(1);
  expect(says()).toBe('');
  vi.advanceTimersByTime(399);
  expect(says()).toBe('');
  vi.advanceTimersByTime(1);
  expect(says()).toBe('¡Un bancal más!');
  // Without large letters there is nothing to wait for, but for what was there to go.
  hud.banner('La bestia sigue en pie', 3, 'Día 4');
  hud.banner('¡Nido abierto!', 2);
  expect(says()).toBe('');
  vi.advanceTimersByTime(GOES);
  expect(says()).toMatch(/sigue en pie/);
  hud.banner(...AWAKES);
  expect(says()).toBe('¡Maíz despierta!');
  vi.advanceTimersByTime(1600 + 400);
  expect(says()).toBe('¡Nido abierto!');
});

it('mientras la cámara llega a la partida no se dice nada más que los peligros, y después, todo lo que esperaba', () => {
  const { hud, says } = room();
  const travels = (on: boolean): void => {
    const b = decodeSnapshot(encodeSnapshot(new World(1)));
    hud.clear({ me: 0, x: 0, y: 0, b }, { x: 0, y: 0, scale: 1 }, on);
  };
  // It is said before the first frame, which is when it is known.
  hud.begin();
  hud.banner('Etapa 1 de 3', 5, 'Bosque');
  expect(says()).toBe('');
  travels(true);
  hud.tip(CONTENT_NEWS);
  vi.advanceTimersByTime(9000);
  expect(says()).toBe('');
  hud.banner(...AWAKES);
  expect(says()).toBe('¡Maíz despierta!');
  vi.advanceTimersByTime(9000);
  expect(says()).toBe('');
  travels(false);
  expect(says()).toMatch(/Etapa 1/);
  // And then it has all of its time.
  vi.advanceTimersByTime(4900);
  expect(says()).toMatch(/Etapa 1/);
});

it('mientras cae un jefe no se dice nada más que los peligros', () => {
  const { hud, says } = room();
  hud.banner('¡Nido abierto!', 2);
  hud.banner('', 2.2);
  hud.banner('La Reina huye sin un cuerno', 2, '¡Amanece!');
  hud.tip(CONTENT_NEWS);
  vi.advanceTimersByTime(2199);
  expect(says()).toBe('');
  vi.advanceTimersByTime(1);
  expect(says()).toMatch(/huye/);
  hud.banner('', 2.2);
  hud.banner(...AWAKES);
  expect(says()).toBe('¡Maíz despierta!');
});

it('lo que solo sirve en ese momento pasa delante de los avisos corrientes, pero no de un peligro ni de las letras grandes', () => {
  const { hud, says, alarm } = room();
  /** Asked for until it is said, as in each frame. */
  const tip = (): void => {
    hud.tip(NOW, 4.5, true);
    vi.advanceTimersByTime(GOES);
    hud.tip(NOW, 4.5, true);
  };
  hud.banner(...AWAKES);
  tip();
  expect(says()).toBe('¡Maíz despierta!');
  hud.begin();
  hud.says.wait(false);
  hud.banner('Vienen por el calor de la bestia', 2.4, 'Noche 3');
  tip();
  expect(says()).toMatch(/Vienen/);
  hud.begin();
  hud.says.wait(false);
  hud.banner('¡Nido abierto!', 2);
  alarm(true);
  tip();
  expect(says()).toBe('¡Nido abierto!');
  alarm(false);
  tip();
  expect(says()).toBe(NOW);
  // Something else takes its place before anybody can read it: it is told again.
  hud.banner('¡Nido abierto!', 2);
  tip();
  expect(says()).toBe(NOW);
  // And once read, never more.
  vi.advanceTimersByTime(4000);
  hud.banner('¡Nido abierto!', 2);
  tip();
  expect(says()).toBe('¡Nido abierto!');
});

it('delante de un jefe lo que hay que leer va al pie, y las letras grandes no', () => {
  const { hud } = table();
  const isLow = (): boolean => at('#banner').classList.contains('low');
  hud.says.low = true;
  hud.banner('¡Nido abierto!');
  expect(isLow()).toBe(true);
  hud.banner('Amanece', 2, 'Día 2');
  vi.advanceTimersByTime(GOES);
  expect(isLow()).toBe(false);
});

it('lo que se quita para decir algo que corre prisa se dice otra vez, y lo que ya se leyó no', () => {
  const isSaid = (read: boolean): boolean => {
    const { hud, says } = room();
    hud.tip(CONTENT_NEWS);
    if (read) hud.unsay(CONTENT_NEWS);
    hud.tip(NOW, 4.5, true);
    vi.advanceTimersByTime(GOES);
    hud.tip(NOW, 4.5, true);
    hud.unsay(NOW);
    vi.advanceTimersByTime(GOES);
    hud.tip(CONTENT_NEWS);
    return says() !== '';
  };
  expect([isSaid(true), isSaid(false)]).toEqual([false, true]);
});

it('con la partida detenida tampoco se acaba el silencio de cuando cae la Reina', () => {
  const { hud } = table();
  const says = (): boolean => document.querySelector('#banner')!.classList.contains('show');
  hud.banner('', 2);
  hud.banner('Amanece', 3);
  vi.advanceTimersByTime(500);
  hud.hold(true);
  vi.advanceTimersByTime(60_000);
  hud.hold(false);
  vi.advanceTimersByTime(1499);
  expect(says()).toBe(false);
  vi.advanceTimersByTime(1);
  expect(says()).toBe(true);
  // What ended before does not make anybody wait.
  hud.says.unsay('Amanece');
  vi.advanceTimersByTime(GOES);
  hud.hold(true);
  vi.advanceTimersByTime(60_000);
  hud.hold(false);
  hud.banner('Cae la noche', 2);
  expect(says()).toBe(true);
});

it('con la partida detenida un cartel no caduca: después dura lo que le quedaba', () => {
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
  vi.advanceTimersByTime(GOES);
  hud.banner('Amanece', 2);
  vi.advanceTimersByTime(1999);
  expect(shown()).toBe(true);
  // Only what it says now can be taken back.
  hud.unsay('Cae la noche 1');
  expect(shown()).toBe(true);
  hud.unsay('Amanece');
  expect(shown()).toBe(false);
});

it('lo que explica algo va en una hoja, y lo que avisa o acompaña a unas letras grandes, no', () => {
  const { hud } = table();
  const long = 'Las plantas despiertas dejan savia al morir: elige una mejora con Q';
  const onLeaf = (...news: [string, number?, string?]): boolean => {
    hud.says.begin();
    hud.banner(...news);
    return at('#banner').classList.contains('tip');
  };
  expect([onLeaf(long), onLeaf('¡Maíz despierta!'), onLeaf(long, 3, 'Volcán')]).toEqual([true, false, false]);
});
