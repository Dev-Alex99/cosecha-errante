import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Boss } from '@ce/shared';
import { Edges, settle, type Side } from '../src/edges.ts';
import type { Scenery } from '../src/sight.ts';
import { Fake } from './fake.ts';
import { Pixels } from './interface.ts';

vi.mock('../src/sound/audio.ts', () => ({ play() {} }));

const view = { width: 1000, height: 600 },
  leaf = { width: 160, height: 40 };
const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
type Box = ReturnType<typeof box>;
const isOver = ({ left, top }: { left: number; top: number }, o: Box, { width, height } = leaf): boolean =>
  left < o.right && left + width > o.left && top < o.bottom && top + height > o.top;

describe('dónde se pone un aviso del borde', () => {
  it('junto a su borde, a la altura de lo que señala', () => {
    expect(settle({ x: 1400, y: 300 }, leaf, 'right', [], view)).toEqual({ left: 832, top: 280 });
    expect(settle({ x: -400, y: 900 }, leaf, 'left', [], view)).toEqual({ left: 8, top: 552 });
    expect(settle({ x: 500, y: -90 }, leaf, 'up', [], view)).toEqual({ left: 420, top: 8 });
    expect(settle({ x: 500, y: 700 }, leaf, 'down', [], view)).toEqual({ left: 420, top: 552 });
  });

  it('nunca encima de otra cosa, y sin salirse de la pantalla', () => {
    const corners = [box(0, 0, 240, 80), box(700, 0, 1000, 130), box(0, 500, 250, 600), box(650, 480, 1000, 600)],
      middle = [box(300, 0, 680, 60), box(350, 540, 640, 590)],
      all = [...corners, ...middle];
    for (const side of ['left', 'right', 'up', 'down'] as Side[])
      for (const x of [-100, 0, 300, 500, 800, 1200])
        for (const y of [-100, 0, 300, 590, 800]) {
          const at = settle({ x, y }, leaf, side, all, view)!;
          expect(all.filter((one) => isOver(at, one))).toEqual([]);
          expect([at.left >= 0, at.left + leaf.width <= 1000, at.top >= 0, at.top + leaf.height <= 600]).toEqual(
            Array(4).fill(true),
          );
          // From the edges of the sides it does not move away.
          expect({ left: 8, right: 832, up: at.left, down: at.left }[side]).toBe(at.left);
        }
  });
});

it('si no cabe en ningún sitio, lo dice', () => {
  expect(settle({ x: 500, y: 0 }, leaf, 'up', [box(0, 0, 1000, 600)], view)).toBeNull();
});

it('deja sitio alrededor, porque al salir lo que se dice late y crece; si no lo hay, al menos no lo tapa', () => {
  // Under the root there are 8 px, and they would leave it against the alarm, which is at its side a little higher.
  const root = box(300, 0, 700, 50),
    alarm = box(500, 20, 800, 58),
    far = ({ left, top }: { left: number; top: number }, { left: l, top: t, right, bottom }: Box): number =>
      Math.max(l - left - leaf.width, left - right, t - top - leaf.height, top - bottom);
  const at = settle({ x: 480, y: -90 }, leaf, 'up', [root, alarm], view)!;
  expect([root, alarm].map((one) => far(at, one) >= 7)).toEqual([true, true]);
  // All the window is taken but for a hole as high as it is.
  expect(
    settle({ x: 480, y: -90 }, leaf, 'up', [box(0, 0, 1000, 200), box(0, 250, 1000, 600), box(0, 200, 50, 250)], view),
  ).toEqual({ left: 400, top: 202 });
});

it('si su borde está lleno, al lado de lo que lo llena', () => {
  // The journey, and the buttons for the right hand.
  const full = [box(700, 0, 1000, 130), box(800, 160, 1000, 600)];
  expect(settle({ x: 1400, y: 300 }, leaf, 'right', full, view)).toEqual({ left: 632, top: 280 });
});

it('se queda en su borde aunque lo que señala ya se vea, y solo se aparta de lo que tiene debajo', () => {
  const at = { x: 500, y: 300 };
  expect(settle(at, leaf, 'up', [], view)).toEqual({ left: 420, top: 8 });
  expect(settle(at, leaf, 'down', [], view)).toEqual({ left: 420, top: 552 });
  expect(settle(at, leaf, 'left', [], view)).toEqual({ left: 8, top: 280 });
  // What is at either side does not move it.
  expect(settle(at, leaf, 'up', [box(0, 0, 300, 600), box(700, 0, 1000, 600)], view)).toEqual({ left: 420, top: 8 });
  expect(settle(at, leaf, 'up', [box(0, 0, 300, 300)], view)).toEqual({ left: 420, top: 8 });
  // Away from the edge above, before pointing far from there; from that of a side, only if there is no other way.
  expect(settle(at, leaf, 'up', [box(400, 0, 700, 450)], view)).toEqual({ left: 232, top: 8 });
  expect(settle({ x: 0, y: 100 }, leaf, 'left', [box(0, 0, 60, 540)], view)).toEqual({ left: 8, top: 548 });
  // Nor out of the screen, where there would be room.
  expect(settle({ x: 200, y: 0 }, leaf, 'up', [box(100, 0, 500, 500)], view)).toEqual({ left: 120, top: 508 });
});

describe('lo que se dice en los bordes', () => {
  let others: Fake[];
  /** How many times it looks at what there is around. */
  let looks: number;
  let hud: Fake, banner: Fake, wide: number;
  const moves = vi.fn<() => void>();
  const sized = (width: number, height: number, left = 0, top = 0): Fake => {
    const one = new Fake();
    Object.assign(one, {
      // As in a browser, what it has is not its own: copying it with `...` gives nothing.
      getBoundingClientRect: () =>
        Object.create({ left, top, width, height, right: left + width, bottom: top + height }) as object,
    });
    return one;
  };
  const empty = {
    me: 0,
    x: 0,
    y: 0,
    b: { players: [], enemies: new Map(), shots: new Map(), pickups: new Map(), plots: [] },
  };
  const sight = { x: -160, y: -90, scale: 4 };
  beforeEach(() => {
    vi.useFakeTimers();
    others = [];
    looks = 0;
    wide = 250.4;
    hud = new Fake();
    banner = sized(400, 40, 440);
    vi.stubGlobal('document', {
      querySelectorAll: () => {
        looks++;
        return others;
      },
      createElement: () => sized(160, 40),
      createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ width: wide }) }),
    });
    vi.stubGlobal('ImageData', Pixels);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.stubGlobal('innerWidth', 1280);
    vi.stubGlobal('innerHeight', 720);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const table = () => {
    const edges = new Edges(hud as unknown as HTMLElement, banner as unknown as HTMLElement, moves);
    const fronts = (): Fake[] => hud.children[0].children;
    const step = (scenery: object = empty): void => edges.step(scenery as Scenery, sight);
    return { edges, fronts, step };
  };
  const right = { x: 300, y: 0, side: 'right' } as const,
    up = { x: 0, y: -172, side: 'up' } as const;

  it('una hoja por lado, que dura lo que tardan en llegar; a quien escucha le dice por dónde', () => {
    const { edges, fronts, step } = table();
    edges.warn([right, { ...right, y: 40 }, up]);
    step();
    expect(fronts().map(({ textContent }) => textContent)).toEqual([
      '¡Ya vienen! por la derecha',
      '¡Ya vienen! por arriba',
    ]);
    vi.advanceTimersByTime(2400);
    step();
    expect(fronts()).toHaveLength(2);
    vi.advanceTimersByTime(200);
    step();
    expect(fronts()).toHaveLength(0);
  });

  it('si por ese lado vuelve el jefe, es a él a quien nombra', () => {
    const { edges, fronts } = table();
    edges.warn([right]);
    edges.warn([{ ...right, boss: Boss.EmberColossus }]);
    expect(fronts().map(({ textContent }) => textContent)).toEqual(['¡El Rescoldo! por la derecha']);
  });

  it('deja ver lo que llega por debajo', () => {
    const { edges, fronts, step } = table();
    edges.warn([right]);
    step();
    expect(fronts()[0].classList.contains('veiled')).toBe(false);
    vi.advanceTimersByTime(200);
    step({ ...empty, x: 145, y: 0 });
    expect(fronts()[0].classList.contains('veiled')).toBe(true);
  });

  it('deja ver a quien está trepando, si su borde cabe en la pantalla', () => {
    const { edges, fronts, step } = table();
    edges.warn([
      { x: 150, y: 0, side: 'right' },
      { x: 0, y: -80, side: 'up' },
      { x: 0, y: 400, side: 'down' },
    ]);
    step();
    expect(fronts().map(({ classList }) => classList.contains('veiled'))).toEqual([true, true, false]);
  });

  it('lo que hay que leer va al pie, por encima de lo que haya, y no baja mientras dice lo mismo', () => {
    const { step } = table();
    const foot = (): string | undefined => banner.values.get('--foot');
    banner.textContent = 'Las piedras rebotan';
    banner.classList.add('show');
    step();
    expect(foot()).toBeUndefined();
    banner.classList.add('low');
    step();
    expect(foot()).toBe('8px');
    others = [sized(300, 40, 500, 660), sized(200, 200, 0, 520), sized(300, 90, 844, 620)];
    vi.advanceTimersByTime(200);
    step();
    // Over the hint and over what it would all but touch. What is at its side does not move it.
    expect(foot()).toBe('108px');
    others = [];
    vi.advanceTimersByTime(200);
    step();
    expect(foot()).toBe('108px');
    banner.textContent = 'Otra cosa';
    vi.advanceTimersByTime(200);
    step();
    expect(foot()).toBe('8px');
  });

  it('su hoja es tan ancha como lo que dice, y se mide otra vez si dice otra cosa o cambia la ventana', () => {
    const { step, edges, fronts } = table();
    const said = (): string | undefined => {
      vi.advanceTimersByTime(200);
      step();
      return banner.values.get('--said');
    };
    banner.textContent = 'Las piedras rebotan';
    for (const name of ['show', 'low']) banner.classList.add(name);
    expect(said()).toBe('252px');
    wide = 300;
    expect(said()).toBe('252px');
    edges.fit();
    expect(said()).toBe('301px');
    wide = 100;
    banner.textContent = 'Otra cosa';
    expect(said()).toBe('101px');
    // And so is what is at the edges: it goes to its place at once.
    edges.warn([right]);
    for (let i = 0; i < 2; i++) said();
    const [front] = fronts(),
      place = (): number => Number.parseFloat(String(front.style.translate));
    expect([place(), front.classList.contains('slides')]).toEqual([1280 - 160 - 8, true]);
    Object.assign(front, { getBoundingClientRect: () => ({ width: 240, height: 60 }) });
    said();
    expect(place()).toBe(1280 - 160 - 8);
    edges.fit();
    step();
    expect([place(), front.classList.contains('slides')]).toEqual([1280 - 240 - 8, false]);
  });

  it('quien vuelve va por delante, diga quien diga que viene también por ahí', () => {
    const { edges, fronts } = table();
    edges.warn([right, { ...right, boss: Boss.EmberColossus }, right]);
    expect(fronts().map(({ textContent }) => textContent)).toEqual(['¡El Rescoldo! por la derecha']);
    expect(fronts().map(({ className }) => className)).toEqual(['front right']);
    expect(fronts()[0].children[1].className).toBe('heard');
  });

  it('se ponen en cuanto salen, sin taparse, y solo después se deslizan', () => {
    const { edges, fronts, step } = table();
    edges.warn([right]);
    step();
    const at = (): unknown[] => fronts().map(({ style }) => style.translate);
    const slides = (): boolean[] => fronts().map(({ classList }) => classList.contains('slides'));
    expect([at(), slides()]).toEqual([['1112px 340px'], [false]]);
    // In the same moment, and both would go to that corner.
    edges.warn([
      { x: 300, y: -172, side: 'right' },
      { x: 300, y: -172, side: 'up' },
    ]);
    step();
    expect([at(), slides()]).toEqual([
      ['1112px 8px', '1112px 56px'],
      [false, false],
    ]);
    vi.advanceTimersByTime(200);
    step();
    expect(slides()).toEqual([true, true]);
    edges.begin();
    expect(fronts()).toEqual([]);
  });

  it('mira alrededor de vez en cuando, y nada si no hay nada que decir', () => {
    const { edges, step } = table();
    step();
    expect(looks).toBe(0);
    // Somewhere else than at the foot.
    banner.textContent = '¡Maíz despierta!';
    edges.warn([right]);
    for (let i = 0; i < 30; i++) {
      step();
      vi.advanceTimersByTime(10);
    }
    expect(looks).toBe(2);
    vi.advanceTimersByTime(3000);
    step();
    const before = looks;
    vi.advanceTimersByTime(1000);
    step();
    expect(looks).toBe(before);
  });

  it('cada hoja late al salir, y quien escucha la página se entera', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { edges, fronts } = table();
    edges.warn([right]);
    expect(fronts()[0].animated).toHaveLength(1);
    expect(hud.children[0]).toMatchObject({ id: 'fronts', role: 'status' });
  });

  it('también deja ver a quien trepa lejos del centro de los lados', () => {
    const { edges, fronts, step } = table();
    others = [sized(1280, 400, 0, 160)];
    edges.warn([
      { x: -150, y: 0, side: 'left' },
      { x: 150, y: 0, side: 'right' },
    ]);
    step();
    expect(fronts().map(({ style }) => style.translate)).toEqual(['8px 112px', '1112px 112px']);
    expect(fronts().map(({ classList }) => classList.contains('veiled'))).toEqual([true, true]);
  });

  it('mira otra vez en cuanto hay otra cosa que leer', () => {
    const { edges, step } = table();
    for (const name of ['show', 'low']) banner.classList.add(name);
    banner.textContent = 'Las piedras rebotan';
    step();
    step();
    expect(looks).toBe(1);
    banner.textContent = 'Otra cosa';
    edges.look();
    step();
    expect(looks).toBe(2);
  });

  it('solo sube al pie lo que se está leyendo allí, y solo por lo que se ve', () => {
    const { edges, step } = table();
    const foot = (): string | undefined => banner.values.get('--foot');
    banner.classList.add('low');
    edges.warn([right]);
    step();
    expect(foot()).toBeUndefined();
    banner.classList.toggle('low', false);
    banner.classList.add('show');
    vi.advanceTimersByTime(200);
    step();
    expect(foot()).toBeUndefined();
    // One that is not seen has no size, and another stays at its right.
    others = [sized(0, 40, 640, 660), sized(300, 90, 900, 620)];
    banner.classList.add('low');
    vi.advanceTimersByTime(200);
    step();
    expect(foot()).toBe('8px');
  });

  it('también deja ver a quien trepa por la izquierda, y a lo largo de todo el borde de arriba', () => {
    const { edges, fronts, step } = table();
    // In the middle of that edge there is something else, and its leaf goes to one side.
    others = [sized(300, 700, 490)];
    edges.warn([
      { x: -150, y: 0, side: 'left' },
      { x: 0, y: -80, side: 'up' },
    ]);
    step();
    expect(fronts()[1].style.translate).toBe('322px 8px');
    expect(fronts().map(({ classList }) => classList.contains('veiled'))).toEqual([true, true]);
  });

  it('la flecha señala su borde: por ahí acaba en punta, y por el otro lado no', () => {
    const { edges, fronts } = table();
    const sides: Side[] = ['left', 'right', 'up', 'down'];
    let drawn: Uint32Array[] = [];
    vi.spyOn(Fake.prototype, 'getContext').mockImplementation(() => ({
      putImageData: ({ data }: { data: Uint8ClampedArray }) => void drawn.push(new Uint32Array(data.buffer)),
    }));
    edges.warn(sides.map((side) => ({ x: 0, y: 0, side })));
    vi.restoreAllMocks();
    expect(fronts()).toHaveLength(4);
    const tips = drawn.map((pixels) => {
      const lit = Array.from(pixels.keys()).filter((i) => pixels[i] !== 0);
      const at = (on: (i: number) => boolean): number => lit.filter(on).length;
      return [at((i) => i % 13 === 0), at((i) => i % 13 === 12), at((i) => i < 13), at((i) => i >= 156)];
    });
    // How many pixels touch the left, the right, the top and the bottom of its picture.
    expect(tips).toEqual([
      [1, 5, 1, 1],
      [5, 1, 1, 1],
      [1, 1, 1, 5],
      [1, 1, 5, 1],
    ]);
    drawn = [];
  });

  it('si al pie no cabe sin tapar lo que hay, lo que hay que leer vuelve a su sitio de siempre', () => {
    const { step } = table();
    for (const name of ['show', 'low']) banner.classList.add(name);
    banner.textContent = 'Las piedras rebotan';
    moves.mockClear();
    step();
    expect([banner.classList.contains('low'), moves.mock.calls.length]).toEqual([true, 1]);
    // The cards open, and above them there is who plays and the alarm.
    others = [sized(400, 400, 300, 320), sized(700, 290, 300)];
    vi.advanceTimersByTime(200);
    step();
    expect([banner.classList.contains('low'), moves.mock.calls.length]).toEqual([false, 2]);
    expect(banner.classList.contains('show')).toBe(true);
  });

  it('no se queda arriba si ahora hay algo allí', () => {
    const { step } = table();
    const foot = (): string | undefined => {
      vi.advanceTimersByTime(200);
      step();
      return banner.values.get('--foot');
    };
    for (const name of ['show', 'low']) banner.classList.add(name);
    banner.textContent = 'Las piedras rebotan';
    others = [sized(400, 200, 440, 520)];
    expect(foot()).toBe('208px');
    others = [];
    expect(foot()).toBe('208px');
    // The alarm comes out there.
    others = [sized(300, 40, 500, 480)];
    expect(foot()).toBe('8px');
  });

  it('la pausa no gasta el tiempo de las hojas', () => {
    const { edges, fronts, step } = table();
    edges.warn([right]);
    step();
    edges.hold(false);
    vi.advanceTimersByTime(1000);
    edges.hold(true);
    vi.advanceTimersByTime(5000);
    edges.hold(true);
    edges.hold(false);
    step();
    expect(fronts()).toHaveLength(1);
    vi.advanceTimersByTime(1400);
    step();
    expect(fronts()).toHaveLength(1);
    vi.advanceTimersByTime(200);
    step();
    expect(fronts()).toHaveLength(0);
  });
});
