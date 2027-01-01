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
          const at = settle({ x, y }, leaf, side, all, view);
          expect(all.filter((one) => isOver(at, one))).toEqual([]);
          expect([at.left >= 0, at.left + leaf.width <= 1000, at.top >= 0, at.top + leaf.height <= 600]).toEqual(
            Array(4).fill(true),
          );
          // From the edges of the sides it does not move away.
          expect({ left: 8, right: 832, up: at.left, down: at.left }[side]).toBe(at.left);
        }
  });
});

it('si su borde está lleno, al lado de lo que lo llena', () => {
  // The journey, and the buttons for the right hand.
  const full = [box(700, 0, 1000, 130), box(800, 160, 1000, 600)];
  expect(settle({ x: 1400, y: 300 }, leaf, 'right', full, view)).toEqual({ left: 632, top: 280 });
});

describe('lo que se dice en los bordes', () => {
  let others: Fake[];
  let hud: Fake, banner: Fake, wide: number;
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
    wide = 250.4;
    hud = new Fake();
    banner = sized(400, 40, 440);
    vi.stubGlobal('document', {
      querySelectorAll: () => others,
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
    const edges = new Edges(hud as unknown as HTMLElement, banner as unknown as HTMLElement);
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
    const { step } = table();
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
    vi.stubGlobal('innerHeight', 700);
    expect(said()).toBe('301px');
    wide = 100;
    banner.textContent = 'Otra cosa';
    expect(said()).toBe('101px');
  });
});
