import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMIES, EnemyKind, Shot, USUAL_SEEDS, type EnemyView, type Snapshot } from '@ce/shared';
import type { ClipArt } from '../src/art/atlas.ts';
import { PACKS } from '../src/art/drawing.ts';
import ofOnion from '../src/art/packed/outlines-onion.json' with { type: 'json' };
import { crouched, plainOnes, type Outlines } from '../src/art/plain.ts';
import { lengthOf } from '../src/art/timeline.ts';
import { HURRY, Gone, Later, download } from '../src/download.ts';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../src/entities/index.ts';
import { shotsToCome } from '../src/entities/stand-in.ts';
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
  /** What the last one may take, in ms. */
  let allowed: number;
  beforeEach(() => {
    asked = [];
    failures = {};
    patience = [];
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      allowed = ms;
      const controller = new AbortController();
      patience.push(controller);
      return controller.signal;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  /** Each time that something is asked for, and whether the browser may give what it kept. */
  let fresh: boolean[];
  let cause: Error;
  const later = (...names: string[]): Later<string> => {
    fresh = [];
    cause = new Error('503');
    return new Later(names, (name, { again }) => {
      asked.push(name);
      fresh.push(again!);
      if ((failures[name] ?? 0) === 0) return Promise.resolve();
      failures[name]--;
      return Promise.reject(cause);
    });
  };
  const load = async (what: Later<string>): Promise<void> => {
    const loaded = what.load();
    await vi.runAllTimersAsync();
    await loaded;
  };

  it('lo que ya no hace falta se deja de pedir, y lo demás sigue', async () => {
    const all = later('a', 'b', 'c');
    failures = { a: 1 };
    void all.want(['a', 'b']);
    void all.drop(['a', 'c']);
    await vi.runAllTimersAsync();
    expect(asked).toEqual(['a', 'b']);
    expect(['a', 'b', 'c'].map((name) => all.isWanted(name))).toEqual([false, true, false]);
  });

  it('quien deja de pedir lo que ya viene de camino sabe cuándo ha llegado, para soltarlo', async () => {
    let arrive = (): void => {};
    const all = new Later(['a'], () => new Promise((resolve) => (arrive = resolve)));
    void all.want(['a']);
    await vi.advanceTimersByTimeAsync(0);
    let isOver = false;
    void all.drop(['a']).then(() => (isOver = true));
    await vi.advanceTimersByTimeAsync(10);
    expect(isOver).toBe(false);
    arrive();
    await vi.advanceTimersByTimeAsync(0);
    expect(isOver).toBe(true);
  });

  it('llega de uno en uno y en su orden, aunque se pida dos veces', async () => {
    let arrive = (): void => {};
    const all = new Later(['a', 'b'], (name) => {
      asked.push(name);
      return new Promise((resolve) => (arrive = resolve));
    });
    const loaded = Promise.all([all.load(), all.load()]);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a']);
    arrive();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a', 'b']);
    arrive();
    await loaded;
    await all.load();
    expect(asked).toEqual(['a', 'b']);
  });

  it('cuando llega, o falla, no deja a nadie esperando a que se le acabe el plazo', async () => {
    let waiting = 0;
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => {
      const { signal } = new AbortController();
      const listen = signal.addEventListener.bind(signal);
      signal.addEventListener = (type: string, hears: EventListener, options?: AddEventListenerOptions) => {
        waiting++;
        options?.signal?.addEventListener('abort', () => waiting--);
        listen(type, hears, options);
      };
      return signal;
    });
    let arrive = (): void => {};
    const all = new Later(['a', 'b'], (name) =>
      name === 'b' ? Promise.reject(new Error('503')) : new Promise((resolve) => (arrive = resolve)),
    );
    const loaded = all.load();
    await vi.advanceTimersByTimeAsync(0);
    expect(waiting).toBe(1);
    arrive();
    await vi.runAllTimersAsync();
    await loaded;
    expect(waiting).toBe(0);
  });

  it('si algo falla no retrasa al resto: se vuelve a pedir después, otras dos veces y sin fiarse de la caché', async () => {
    const all = later('a', 'b', 'c');
    failures = { a: 1, b: 9 };
    const loaded = all.load();
    await vi.advanceTimersByTimeAsync(1999);
    expect(asked).toEqual(['a', 'b', 'c']);
    await vi.advanceTimersByTimeAsync(1);
    expect(asked.slice(3)).toEqual(['a', 'b']);
    await vi.advanceTimersByTimeAsync(7999);
    expect(asked).toHaveLength(5);
    await vi.advanceTimersByTimeAsync(1);
    await loaded;
    expect(asked.slice(5)).toEqual(['b']);
    expect(fresh).toEqual([false, false, false, true, true, true]);
    expect(vi.mocked(console.warn).mock.calls.map(([text]) => text)).toEqual(
      ['a', 'b', 'b', 'b'].map((name) => `No se pudo descargar ${name}`),
    );
  });

  it('lo que se dio por perdido se vuelve a pedir la próxima vez, con el mismo límite', async () => {
    const all = later('a', 'b');
    failures = { b: 4 };
    await load(all);
    expect(asked).toEqual(['a', 'b', 'b', 'b']);
    await load(all);
    expect(asked.slice(4)).toEqual(['b', 'b']);
    expect(fresh.slice(4)).toEqual([true, true]);
    await load(all);
    expect(asked).toHaveLength(6);
  });

  it('si ya no existe lo dice una sola vez, y solo después de insistir', async () => {
    const all = later('a', 'b');
    const told = vi.fn<() => void>();
    all.onGone = told;
    // It only fails: it may come another time.
    failures = { a: 3 };
    await load(all);
    expect(told).not.toHaveBeenCalled();

    cause = new Gone('404');
    failures = { a: 99 };
    await load(all);
    await load(all);
    expect(asked.filter((name) => name === 'a')).toHaveLength(9);
    expect(told).toHaveBeenCalledOnce();
  });

  it('si solo falta un momento, mientras se cambia de versión, no dice nada', async () => {
    const all = later('a');
    const told = vi.fn<() => void>();
    all.onGone = told;
    cause = new Gone('404');
    failures = { a: 2 };
    await load(all);
    expect(asked).toEqual(['a', 'a', 'a']);
    expect(told).not.toHaveBeenCalled();
  });

  it('se pide de forma que se pueda dejar a medias, y una respuesta mala es un fallo', async () => {
    const { signal } = new AbortController();
    const fetched = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response('ok'));
    vi.stubGlobal('fetch', fetched);
    expect(await (await download('a', { signal })).text()).toBe('ok');
    expect(fetched).toHaveBeenLastCalledWith('a', { signal, cache: 'default' });
    fetched.mockResolvedValueOnce(new Response('', { status: 503 }));
    const failed = download('a', { again: true });
    await expect(failed).rejects.toThrow('a: 503');
    await expect(failed).rejects.not.toBeInstanceOf(Gone);
    expect(fetched).toHaveBeenLastCalledWith('a', { signal: undefined, cache: 'reload' });
    fetched.mockResolvedValueOnce(new Response('', { status: 404 }));
    await expect(download('a')).rejects.toBeInstanceOf(Gone);
  });

  it('lo que hace falta antes pasa delante de lo que esperaba, y lo que ya no hace falta no se pide', async () => {
    const arrive: (() => void)[] = [];
    const all = new Later(['a', 'b', 'c', 'd'], (name) => {
      asked.push(name);
      return new Promise((resolve) => arrive.push(resolve));
    });
    const next = async (): Promise<void> => {
      arrive.shift()!();
      await vi.advanceTimersByTimeAsync(0);
    };
    void all.want(['a', 'b', 'c']);
    // What is on its way goes on.
    void all.want(['d', 'c']);
    expect(asked).toEqual(['a']);
    await next();
    await next();
    expect(asked).toEqual(['a', 'd', 'c']);
    await next();
    // Once there is nothing left to do, it can still be asked for.
    void all.want(['a', 'b', 'c', 'd']);
    expect(asked).toEqual(['a', 'd', 'c', 'b']);
  });

  it('mientras espera para insistir trae lo nuevo, y repetir lo que hace falta no gasta intentos ni da más', async () => {
    const all = later('a', 'b');
    failures = { a: 9 };
    void all.want(['a']);
    await vi.advanceTimersByTimeAsync(1000);
    for (let i = 0; i < 9; i++) void all.want(['a', 'b']);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a', 'b']);
    await vi.runAllTimersAsync();
    for (let i = 0; i < 9; i++) await all.want(['a', 'b']);
    expect(asked).toEqual(['a', 'b', 'a', 'a']);
    // Only when somebody asks for it again.
    await load(all);
    expect(asked).toHaveLength(7);
  });

  it('volver a pedir a mitad de los intentos no los empieza de nuevo', async () => {
    const all = later('a');
    failures = { a: 9 };
    void all.load();
    await vi.advanceTimersByTimeAsync(2000);
    await load(all);
    expect(asked).toHaveLength(3);
  });

  it('lo que nunca termina también deja paso', async () => {
    void new Later(['a', 'b'], (name, { signal }) => {
      asked.push(name);
      return new Promise((_, reject) => signal!.addEventListener('abort', () => reject(new Error('timeout'))));
    }).load();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a']);
    expect(allowed).toBe(20_000);
    patience[0].abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(asked).toEqual(['a', 'b']);
  });

  it('cuando alguien lo espera, ni lo que está en camino ni lo que se repite tarda lo de siempre', async () => {
    const all = new Later(['a'], (name, { signal }) => {
      asked.push(name);
      return new Promise((_, reject) => signal!.addEventListener('abort', () => reject(new Error('timeout'))));
    });
    void all.load();
    await vi.advanceTimersByTimeAsync(0);
    expect(allowed).toBe(20_000);
    let isOver = false;
    void all.hurry().then(() => (isOver = true));
    // It was already on its way, and from then on it has as long as the next ones.
    for (const times of [1, 2, 3]) {
      expect(asked).toHaveLength(times);
      expect(allowed).toBe(HURRY.patience);
      patience.at(-1)!.abort();
      await vi.advanceTimersByTimeAsync(HURRY.rest);
    }
    expect(isOver).toBe(true);
    // Later nobody waits.
    void all.load();
    await vi.advanceTimersByTimeAsync(0);
    expect(allowed).toBe(20_000);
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
  const plain = new Map([...plainOnes(picture), ...plainOnes(picture, ofOnion as Outlines)]);
  const drawn = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const [first, ...later] = PACKS.map((name) => new Set(Object.keys(PACKED[name].clips)));
  const namesOf = ({ clip, resting }: Clip): string[] => [clip, resting].filter((name) => name !== undefined);

  /** Where the feet of a body are, from its left side: with its legs, if they are drawn apart. */
  const feetOf = ({ legs = [], body = [] }: ClipArt['layers']): number[] =>
    body.flatMap((frame, i) => {
      const parts = [frame, legs[i] ?? null].filter((part) => part !== null);
      if (parts.length === 0) return [];
      const left = Math.min(...parts.map(({ ax, texture }) => -ax * texture.width)),
        right = Math.max(...parts.map(({ ax, texture }) => (1 - ax) * texture.width));
      return [-left / (right - left)];
    });

  it('se ve con su tamaño y su sombra en todo lo que hace, también al disparar: nadie recibe un golpe de algo invisible', () => {
    const doing = Object.values(ENEMY_CARDS).flatMap(({ clips }) => Object.values(clips).flatMap(namesOf));
    // Those of the workshop are not used until their drawings are here: before, what is seen is what stands in for them.
    const flying = Object.values({ ...SHOT_CARDS, [Shot.OakStone]: shotsToCome[Shot.OakStone] }).flatMap(({ clip }) =>
      namesOf(clip),
    );
    const missing = [...doing, ...flying].filter((name) => !first.has(name));
    expect(missing.length).toBeGreaterThan(15);
    for (const name of missing) {
      const { layers, timeline, height } = plain.get(name)!;
      const [body] = layers.body!;
      const real = feetOf(drawn.get(name)!.layers);
      expect(body).not.toBeNull();
      expect(Object.keys(layers)).toEqual(
        doing.includes(name) || drawn.get(name)!.layers.ground ? ['body', 'ground'] : ['body'],
      );
      // Without a blow it is over at once: nobody waits for it.
      expect(lengthOf(timeline)).toBe(timeline.blow * 2);
      // Held by its feet, as the drawing: it does not jump when that one arrives.
      // Whoever leans or comes up from below is not so in every frame, but it does pass by there.
      expect(Math.min(...real.map((ax) => Math.abs(body!.ax - ax)))).toBeLessThan(0.25);
      expect(height).toBeGreaterThan(0);
    }
    // What only passes by is not there: it would cover whoever does it.
    const passing = later.flatMap((names) => [...names]).filter((name) => /\.(birth|hurt|burn|die)$/.test(name));
    expect(passing.length).toBeGreaterThan(5);
    expect(passing.filter((name) => plain.has(name))).toEqual([]);
  });

  const CALM: Readonly<Record<string, string>> = {
    molten: 'flow',
    blizzard: 'stalk',
    famine: 'starve',
    'freed-queen': 'run',
    'last-freed': 'run',
    'last-fury': 'run',
  };
  it('avisa de cualquier golpe agachándose, sin mover los pies, y se levanta al darlo', () => {
    const warnings = Object.entries(ENEMY_CARDS).flatMap(([kind, { clips }]) =>
      Object.entries(clips)
        .filter(([, { pace, clip }]) => pace === 'toBlow' && !first.has(clip))
        .map(([state, { clip }]) => ({ kind: Number(kind) as EnemyKind, state, entity: clip.split('.')[0] })),
    );
    // Nobody declares it: every enemy that is not in the first pack has at least one, the Rescoldo has two drawings, the
    // White Hunger, three, and the Queens five more.
    expect(new Set(warnings.map(({ entity }) => entity)).size).toBe(17);
    const assets = { sprite: () => Texture.EMPTY, clip: (name: string) => plain.get(name) };
    for (const { kind, state, entity } of warnings) {
      const scene = { assets, layers: new Layers(), lights: { add() {} }, fx: { add() {} }, time: 0, frame: 0 };
      const enemies = new Enemies(scene as unknown as Scene);
      const seen = (doing: string, age: number): Texture => {
        const one = {
          id: 1,
          kind,
          x: 40,
          y: 20,
          hp: 1,
          state: doing,
          age,
          burning: false,
          weeps: 0,
        } as unknown as EnemyView;
        const b = { tick: 2, players: [], shots: new Map(), enemies: new Map([[1, one]]) } as unknown as Snapshot;
        scene.frame++;
        enemies.draw({ a: b, b, t: 1 } as unknown as FrameData);
        return (scene.layers.bodies.children.find(({ visible }) => visible) as Sprite).texture;
      };
      const ticks = ENEMIES[kind].states[state].ticks!;
      // How it goes just before that blow, which may be another drawing.
      const calm = CALM[entity] ?? 'walk',
        [walks] = ENEMY_CARDS[kind].clips[calm].clip.split('.');
      expect([seen(calm, 5), seen(state, 0), seen(state, ticks - 1), seen(state, ticks)]).toEqual([
        picture(walks, 'body'),
        picture(entity, 'crouch'),
        picture(entity, 'crouch'),
        picture(entity, 'body'),
      ]);
    }
  });

  it('agachado es más bajo y más ancho, y sigue teniendo su silueta', () => {
    expect(
      crouched({ body: [-4, -10, 8, 10], rows: Array.from({ length: 10 }, (_, y) => [0, y < 5 ? 4 : 8]).flat() }),
    ).toEqual({
      body: [-5, -6, 10, 6],
      rows: [0, 5, 0, 5, 0, 5, 0, 10, 0, 10, 0, 10],
    });
  });

  it('no puede ser un cultivo de los de siempre: la interfaz hace con él sus iconos al abrir la página', () => {
    for (const crop of USUAL_SEEDS) expect([...first]).toContain(CROP_CARDS[crop].pickup.lie.clip);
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
      const b = { tick: 2, players: [], shots: new Map(), enemies: new Map([[1, wasp as unknown as EnemyView]]) };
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
