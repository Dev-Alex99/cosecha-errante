import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EnemyKind, type EnemyView, type Snapshot } from '@ce/shared';
import { plainOnes, type ClipArt } from '../src/art/atlas.ts';
import { PACKS } from '../src/art/drawing.ts';
import { lengthOf } from '../src/art/timeline.ts';
import { bringInOrder, download } from '../src/download.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../src/entities/index.ts';
import type { Clip } from '../src/render/clips.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { PACKED, packedClips } from './packed.ts';

describe('lo que se descarga ya empezada la partida', () => {
  let asked: string[];
  /** How many times each one fails before it arrives. */
  let failures: Record<string, number>;
  let patience: AbortController[];
  beforeEach(() => {
    asked = [];
    failures = {};
    patience = [];
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const controller = new AbortController();
      patience.push(controller);
      return controller.signal;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const bring = (name: string): Promise<void> => {
    asked.push(name);
    if ((failures[name] ?? 0) === 0) return Promise.resolve();
    failures[name]--;
    return Promise.reject(new Error('503'));
  };

  it('llega de uno en uno y en su orden', async () => {
    let arrive = (): void => {};
    const all = bringInOrder(['a', 'b'], (name) => {
      asked.push(name);
      return new Promise((resolve) => (arrive = resolve));
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a']);
    arrive();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a', 'b']);
    arrive();
    expect(await all).toEqual([]);
  });

  it('si algo falla no retrasa al resto: se vuelve a pedir después, otras dos veces', async () => {
    failures = { a: 1, b: 9 };
    const all = bringInOrder(['a', 'b', 'c'], bring);
    await vi.advanceTimersByTimeAsync(1999);
    expect(asked).toEqual(['a', 'b', 'c']);
    await vi.advanceTimersByTimeAsync(1);
    expect(asked.slice(3)).toEqual(['a', 'b']);
    await vi.advanceTimersByTimeAsync(7999);
    expect(asked).toHaveLength(5);
    await vi.advanceTimersByTimeAsync(1);
    expect(await all).toEqual(['b']);
    expect(asked.slice(5)).toEqual(['b']);
    expect(vi.mocked(console.warn).mock.calls.map(([text]) => text)).toEqual(
      ['a', 'b', 'b', 'b'].map((name) => `No se pudo descargar ${name}`),
    );
  });

  it('se pide de forma que se pueda dejar a medias, y una respuesta mala es un fallo', async () => {
    const { signal } = new AbortController();
    const fetched = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('ok'));
    vi.stubGlobal('fetch', fetched);
    expect(await (await download('a', signal)).text()).toBe('ok');
    expect(fetched).toHaveBeenCalledWith('a', { signal });
    fetched.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(download('a')).rejects.toThrow('a: 503');
  });

  it('lo que nunca termina también deja paso', async () => {
    void bringInOrder(['a', 'b'], (name, signal) => {
      asked.push(name);
      return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('timeout'))));
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a']);
    patience[0].abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a', 'b']);
  });
});

describe('quien todavía no tiene su dibujo', () => {
  const pictures = new Map<string, Texture>();
  const picture = (entity: string, layer: string): Texture => {
    const key = `${entity} ${layer}`;
    const known = pictures.get(key) ?? new Texture({ source: new TextureSource({ width: 9, height: 9 }) });
    pictures.set(key, known);
    return known;
  };
  const plain = plainOnes(picture);
  const drawn = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const [first, ...later] = PACKS.map((name) => new Set(Object.keys(PACKED[name].clips)));
  const namesOf = ({ clip, resting }: Clip): string[] => [clip, resting].filter((name) => name !== undefined);

  it('se ve con su tamaño y su sombra en todo lo que hace, también al disparar: nadie recibe un golpe de algo invisible', () => {
    const doing = Object.values(ENEMY_CARDS).flatMap(({ clips }) => Object.values(clips).flatMap(namesOf));
    const flying = Object.values(SHOT_CARDS).flatMap(({ clip }) => namesOf(clip));
    const missing = [...doing, ...flying].filter((name) => !first.has(name));
    expect(missing.length).toBeGreaterThan(15);
    for (const name of missing) {
      const { layers, timeline, height } = plain.get(name)!;
      const [body] = layers.body!;
      const real = drawn.get(name)!.layers.body!.find((frame) => frame)!;
      expect(body).not.toBeNull();
      expect(Object.keys(layers)).toEqual(doing.includes(name) ? ['body', 'ground'] : ['body']);
      expect(lengthOf(timeline)).toBe(0);
      // Held by its feet, as the drawing: it does not jump when that one arrives.
      expect(Math.abs(body!.ax - real.ax)).toBeLessThan(0.25);
      expect(height).toBeGreaterThan(0);
    }
    // What only passes by is not there: it would cover whoever does it.
    const passing = later.flatMap((names) => [...names]).filter((name) => /\.(birth|hurt|burn|die)$/.test(name));
    expect(passing.length).toBeGreaterThan(5);
    expect(passing.filter((name) => plain.has(name))).toEqual([]);
  });

  it('no puede ser un cultivo: la interfaz hace con él sus iconos al abrir la página', () => {
    for (const { pickup } of Object.values(CROP_CARDS)) expect([...first]).toContain(pickup.lie.clip);
  });

  it('cambia por su dibujo cuando llega, en el mismo sitio y sin dejar nada', () => {
    const NOTHING: ClipArt = { timeline: { ends: [0], loop: false, blow: 0 }, layers: {}, height: 0 };
    const clips = new Map(plain);
    const assets = { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name) ?? NOTHING };
    const nothing = { add() {}, puff() {} };
    const scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 0, frame: 0 };
    const enemies = new Enemies(scene as unknown as Scene);
    enemies.born(1);
    const wasp = { id: 1, kind: EnemyKind.Wasp, x: 40, y: 20, hp: 1, state: 'walk', age: 0, burning: true };
    const show = (): [Texture, number][] => {
      scene.frame++;
      const b = { tick: 2, players: [], enemies: new Map([[1, wasp as unknown as EnemyView]]) };
      enemies.draw({ a: b as unknown as Snapshot, b: b as unknown as Snapshot, t: 1 } as unknown as FrameData);
      const { bodies, shadows } = scene.layers;
      return [...shadows.children, ...bodies.children]
        .filter(({ visible }) => visible)
        .map((s) => [(s as Sprite).texture, s.x]);
    };
    // Neither its birth nor the fire hide it.
    expect(show()).toEqual([
      [picture('wasp', 'ground'), 40],
      [picture('wasp', 'body'), 40],
    ]);
    for (const [name, art] of drawn) clips.set(name, art);
    const seen = show();
    expect(seen.length).toBeGreaterThan(2);
    const mine = new Set(
      [...drawn.values()].flatMap(({ layers }) =>
        Object.values(layers)
          .flat()
          .map((f) => f?.texture),
      ),
    );
    for (const [texture, x] of seen) expect([mine.has(texture), x]).toEqual([true, 40]);
  });
});
