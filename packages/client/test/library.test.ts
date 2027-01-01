import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Library, type RecordedSet } from '../src/sound/library.ts';
import type { Loop, Sound } from '../src/sound/sounds.ts';
import { OF_THE_GUIDE } from '../src/sound/lesson.ts';
import { OF_ONION } from '../src/sound/onion.ts';
import { COMMON } from '../src/sound/recipe.ts';
import { STAND_IN, SYNTH } from '../src/sound/synth.ts';

/** What the browser gives of any file, as far as it matters here. */
const WAVE = vi.hoisted(() => ({
  sampleRate: 10,
  length: 100,
  numberOfChannels: 1,
  getChannelData: () => new Float32Array(100),
}));
vi.mock('../src/sound/synth.ts', async (original) => ({
  ...(await original<typeof import('../src/sound/synth.ts')>()),
  synthesize: (names: readonly string[]) => synthesis(names),
}));

const HIT: Sound = {
  pack: 'start',
  takes: [[0, 1]],
  group: 'effects',
  gain: 0,
  priority: 1,
  voices: 1,
  pitch: 0,
  gap: 0,
  distance: null,
  ducks: null,
};
// Its file is its address: '/cal' and 'm.webm', or 'm.m4a'.
const LOOP: Loop = {
  group: 'music',
  gain: 0,
  scenes: ['day'],
  seconds: 2,
  beat: 0,
  parts: {
    webm: [
      [4, 0.1],
      [6, 0.1],
    ],
    m4a: [
      [4, 0.1],
      [5, 0.1],
    ],
  },
};

const FILES = { start: 'menu', calm: 'day', night: 'game' } as const;
const set = (sounds: RecordedSet['manifest']['sounds'] = { hit: HIT }): RecordedSet => ({
  manifest: { files: FILES, sounds, loops: { calm: LOOP } },
  urls: Object.fromEntries(
    Object.keys(FILES).flatMap((file) => ['webm', 'm4a'].map((ext) => [`${file}.${ext}`, `/${file}.${ext}`])),
  ),
});

/** What the game takes to make its sounds. */
let synthesis: (names: readonly string[]) => Promise<unknown>;
let asked: string[];
/** Those that the browser could not give from what it kept. */
let fresh: string[];
let opus: boolean;
let silent: boolean;
/** How many times each address fails before it answers. */
let failures: Record<string, number>;

beforeEach(() => {
  synthesis = () => Promise.resolve(WAVE);
  asked = [];
  fresh = [];
  opus = true;
  silent = false;
  failures = {};
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', (url: string, { cache }: RequestInit) => {
    const probe = url.startsWith('data:');
    if (!probe) asked.push(url);
    if (cache === 'reload') fresh.push(url);
    const fails = (failures[url] ?? 0) > 0;
    if (fails) failures[url]--;
    const bytes = new TextEncoder().encode(probe ? 'probe' : url).buffer;
    return Promise.resolve({ ok: !fails, status: 503, arrayBuffer: () => Promise.resolve(bytes) });
  });
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData(bytes: ArrayBuffer) {
        const text = new TextDecoder().decode(bytes);
        if (text === 'probe' && !opus) return Promise.reject(new Error('no opus'));
        return Promise.resolve({ ...WAVE, text, duration: text === 'probe' && silent ? 0 : 4 });
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('pide cada archivo cuando hace falta, en el orden de los momentos y una sola vez', async () => {
  const library = new Library(set());
  const arrived: string[] = [];
  library.onArrive = (file) => void arrived.push(file);
  await library.prepare(['menu']);
  expect(asked).toEqual(['/start.webm']);
  for (let i = 0; i < 3; i++) await library.prepare(['menu', 'game', 'end']);
  expect(asked).toEqual(['/start.webm', '/night.webm']);
  await library.load();
  await library.load();
  expect(asked).toEqual(['/start.webm', '/night.webm', '/calm.webm']);
  expect(arrived.filter((file) => file in FILES)).toEqual(['start', 'night', 'calm']);
  expect([...library.buffers.keys()]).toEqual([SYNTH, 'start', 'night']);
  expect([...library.reels.keys()]).toEqual(['calm']);
});

it('lo que se dice igual con cada foto de la partida no se vuelve a mirar, y lo que cambia sí', async () => {
  const library = new Library(set());
  await library.prepare(['menu']);
  const want = vi.spyOn(library.later, 'want');
  await library.prepare(['menu']);
  expect(want).not.toHaveBeenCalled();
  await library.prepare(['menu'], ['game']);
  await library.prepare(['menu', 'game'], ['game']);
  expect(want).toHaveBeenCalledTimes(2);
  // Something else may have changed what there is.
  library.leave('game');
  await library.prepare(['menu', 'game'], ['game']);
  expect(want).toHaveBeenCalledTimes(3);
});

it('lo grabado no espera a que el juego fabrique los suyos, que en un equipo lento tarda segundos', async () => {
  let finish = (): void => {};
  synthesis = () => new Promise((resolve) => (finish = () => resolve(WAVE)));
  const library = new Library(set());
  const all = library.load();
  await library.later.load();
  expect([...library.buffers.keys(), ...library.reels.keys()]).toEqual(['start', 'night', 'calm']);
  for (const file of [SYNTH, STAND_IN]) {
    finish();
    await vi.waitFor(() => expect(library.buffers.has(file)).toBe(file === SYNTH));
  }
  await all;
});

it('lo que el juego no consigue fabricar se intenta tres veces, no en cada foto de la partida', async () => {
  let times = 0;
  synthesis = () => Promise.reject(new Error(`${++times}`));
  const library = new Library(null);
  for (let i = 0; i < 5; i++) {
    const done = library.prepare(['menu']);
    await vi.runAllTimersAsync();
    await done;
  }
  expect(times).toBe(3);
});

it('volver a pedir lo que falta no trae nada antes de su momento', async () => {
  const library = new Library(set());
  await library.later.load();
  expect(asked).toEqual([]);
  await library.prepare(['menu']);
  await library.later.load();
  expect(asked).toEqual(['/start.webm']);
});

it('a quien lo pide todo le llega todo, aunque el juego diga después lo que hace falta', async () => {
  const library = new Library(set());
  const all = library.load();
  void library.prepare(['menu']);
  await all;
  expect(asked).toEqual(['/start.webm', '/night.webm', '/calm.webm']);
});

it('da un minuto a cada archivo: la música pesa mucho más que un dibujo', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  await new Library(set()).load();
  expect(new Set(timeout.mock.calls.flat())).toEqual(new Set([60_000]));
});

it.each([
  ['no se puede leer', () => (opus = false)],
  ['se lee vacío', () => (silent = true)],
])('donde Opus %s, pide AAC', async (_, breakIt) => {
  breakIt();
  await new Library(set()).load();
  expect(asked).toEqual(['/start.m4a', '/night.m4a', '/calm.m4a']);
});

it('un sonido grabado ocupa el sitio del que hace el juego, y el resto sigue siendo del juego', () => {
  const { sounds } = new Library(set());
  expect(sounds.hit).toEqual(HIT);
  expect(sounds.boom?.pack).toBe(SYNTH);
  expect(sounds.victory).toBeUndefined();
});

it('sin sonidos grabados no se descarga nada; con todos, el juego no hace ninguno', async () => {
  const none = new Library(null);
  await none.load();
  expect(asked).toEqual([]);
  expect([...none.buffers.keys()]).toEqual([SYNTH]);
  const all = new Library(set(Object.fromEntries(Object.keys(none.sounds).map((name) => [name, HIT]))));
  await all.prepare(['menu']);
  expect([...all.buffers.keys()]).toEqual(['start']);
});

it('mientras un sonido grabado no llega se oye el que hace el juego, que luego se olvida', async () => {
  const library = new Library(set({ hit: HIT, boom: { ...HIT, pack: 'night' }, victory: { ...HIT, pack: 'night' } }));
  await library.prepare(['menu']);
  expect(library.buffers.get(STAND_IN)!.bytes).toBeGreaterThan(0);
  expect(library.soundOf('hit')).toEqual(HIT);
  expect(library.soundOf('boom')).toMatchObject({ pack: STAND_IN });
  // The game does not make this one: until its file is here, nothing is heard.
  expect(library.soundOf('victory')?.pack).toBe('night');
  expect(library.soundOf('kill')?.pack).toBe(SYNTH);
  expect(library.soundOf('accept')).toBeUndefined();
  await library.load();
  expect(library.soundOf('boom')?.pack).toBe('night');
  expect(library.buffers.has(STAND_IN)).toBe(false);
});

it('los de un jefe se hacen cuando llega su momento, venga antes o después que su código', async () => {
  const roar = { ...COMMON, gain: 0, seconds: 1, write() {} };
  const [early, late] = [new Library(set()), new Library(set())];
  await early.prepare(['menu', 'boss']);
  await late.prepare(['menu']);
  for (const library of [early, late]) library.add('boss', { queenClimb: roar, hit: roar });
  await vi.waitFor(() => expect(early.buffers.get('boss')?.bytes).toBeGreaterThan(0));
  expect(late.buffers.has('boss')).toBe(false);
  await late.prepare(['menu', 'boss']);
  expect(late.buffers.get('boss')?.bytes).toBeGreaterThan(0);
  expect(late.soundOf('queenClimb')).toMatchObject({ pack: 'boss', takes: { length: 3 } });
  // The recorded one stays.
  expect(late.soundOf('hit')).toEqual(HIT);
});

it('los de lo que ha quedado atrás se olvidan, y se vuelven a hacer cuando vuelve', async () => {
  const roar = { ...COMMON, gain: 0, seconds: 1, write() {} };
  const library = new Library(set());
  library.add('ember', { emberWarn: roar });
  library.add('hunger', { hungerWarn: roar });
  const kept = (): boolean[] => (['ember', 'hunger'] as const).map((one) => library.buffers.has(one));
  await library.prepare(['menu', 'ember']);
  expect(kept()).toEqual([true, false]);
  // It is not needed any more, but nobody has said that it is over.
  await library.prepare(['menu', 'village']);
  expect(kept()).toEqual([true, false]);
  await library.prepare(['menu', 'hunger'], ['ember']);
  expect(kept()).toEqual([false, true]);
  await library.prepare(['menu', 'ember'], ['hunger']);
  expect(kept()).toEqual([true, false]);
  // For the tools, all at once.
  await library.load();
  expect(kept()).toEqual([true, true]);
  // And they stay, without having to be made again.
  void library.prepare(['menu'], ['ember', 'hunger']);
  expect(kept()).toEqual([true, true]);
});

it('lo que se deja mientras aún se está haciendo tampoco se queda, salvo que se vuelva a pedir', async () => {
  const roar = { ...COMMON, gain: 0, seconds: 1, write() {} };
  const library = new Library(set());
  library.add('entrance', { hillCalls: roar });
  const isKept = (): boolean => library.buffers.has('entrance');
  const made: (readonly string[])[] = [];
  synthesis = (names) => {
    made.push(names);
    return Promise.resolve(WAVE);
  };
  library.bringNow('entrance');
  library.leave('entrance');
  await vi.advanceTimersByTimeAsync(20);
  expect([made.length, isKept()]).toEqual([1, false]);
  // Told again, and left and told again before it is ready.
  library.add('entrance', { hillCalls: roar });
  library.bringNow('entrance');
  library.leave('entrance');
  library.bringNow('entrance');
  await vi.advanceTimersByTimeAsync(20);
  expect(isKept()).toBe(true);
  // The same sounds as the first time, and not none of them.
  expect(made).toEqual([['hillCalls'], ['hillCalls']]);
});

/** What is made from now on, in order. */
const watchMade = (): string[][] => {
  const made: string[][] = [];
  synthesis = (names) => {
    made.push([...names]);
    return Promise.resolve(WAVE);
  };
  return made;
};
/** Whether there is a wave for every sound of that part. */
const isHeard = (library: Library, part: object): boolean =>
  (Object.keys(part) as (keyof Library['sounds'])[]).every((name) => {
    const sound = library.soundOf(name);
    return sound !== undefined && library.buffers.has(sound.pack);
  });

describe.each([
  ['la cebolla antes que la guía', OF_ONION, OF_THE_GUIDE],
  ['la guía antes que la cebolla', OF_THE_GUIDE, OF_ONION],
])('dos partes traen sonidos para el mismo momento: %s', (_, first, second) => {
  const EACH_ONCE = [Object.keys(first), Object.keys(second)];
  const heard = (library: Library): boolean[] => [first, second].map((part) => isHeard(library, part));
  /** It has already made those that it has from the start. */
  const start = async (): Promise<[Library, string[][]]> => {
    const library = new Library(null);
    await library.prepare(['menu']);
    return [library, watchMade()];
  };

  it('suenan las dos si llegan antes de su momento', async () => {
    const [library, made] = await start();
    for (const part of [first, second]) library.add('game', part);
    expect([made, heard(library)]).toEqual([[], [false, false]]);
    await library.prepare(['menu', 'game']);
    expect([made, heard(library)]).toEqual([EACH_ONCE, [true, true]]);
  });

  it('suenan las dos si su momento ya ha llegado, y ninguna se hace dos veces', async () => {
    const [library, made] = await start();
    await library.prepare(['menu', 'game']);
    library.add('game', first);
    // The second one comes while the first one is still being made, and then both are told again.
    for (const part of [second, first, second]) library.add('game', part);
    await vi.waitFor(() => expect(heard(library)).toEqual([true, true]));
    await library.prepare(['menu', 'game']);
    library.add('game', second);
    await library.load();
    expect(made).toEqual(EACH_ONCE);
  });

  it('se sueltan las dos, y la que llega después espera a que vuelva su momento', async () => {
    const [library, made] = await start();
    library.add('village', first);
    await library.prepare(['menu', 'village']);
    await library.prepare(['menu'], ['village']);
    library.add('village', second);
    await vi.advanceTimersByTimeAsync(20);
    expect([made, heard(library)]).toEqual([EACH_ONCE.slice(0, 1), [false, false]]);
    await library.prepare(['menu', 'village']);
    expect([made, heard(library)]).toEqual([
      [EACH_ONCE[0], ...EACH_ONCE],
      [true, true],
    ]);
    await library.prepare(['menu'], ['village']);
    expect([...library.buffers.keys()]).toEqual([SYNTH]);
  });

  it('si su momento pasa mientras se hace la primera, la segunda no se hace', async () => {
    const [library, made] = await start();
    for (const part of [first, second]) library.add('village', part);
    library.bringNow('village');
    library.leave('village');
    await vi.advanceTimersByTimeAsync(20);
    expect([made, heard(library)]).toEqual([EACH_ONCE.slice(0, 1), [false, false]]);
    library.bringNow('village');
    await vi.advanceTimersByTimeAsync(20);
    expect([made, heard(library)]).toEqual([
      [EACH_ONCE[0], ...EACH_ONCE],
      [true, true],
    ]);
  });
});

it('no guarda los que hace el juego por uno grabado que no tiene sustituto', async () => {
  const { manifest, urls } = set({ hit: HIT, victory: { ...HIT, pack: 'night' } });
  const library = new Library({ manifest: { ...manifest, files: { ...FILES, night: 'end' } }, urls });
  await library.prepare(['menu']);
  expect([...library.buffers.keys()]).toEqual([SYNTH, 'start']);
});

it('si un archivo falla sigue con los demás y lo pide otras dos veces; lo que dio por perdido, cuando se le dice', async () => {
  failures = { '/start.webm': 2, '/night.webm': 3 };
  const library = new Library(set());
  const settle = async (loaded: Promise<void>): Promise<void> => {
    await vi.runAllTimersAsync();
    await loaded;
  };
  await settle(library.load());
  expect(asked.slice(0, 3)).toEqual(['/start.webm', '/night.webm', '/calm.webm']);
  const times = (url: string): number => asked.filter((one) => one === url).length;
  expect([times('/start.webm'), times('/night.webm'), times('/calm.webm')]).toEqual([3, 3, 1]);
  // The browser may have kept it as it came the first time.
  expect(fresh).toHaveLength(4);
  expect([...library.buffers.keys()]).toEqual([SYNTH, 'start']);
  await settle(library.prepare(['menu', 'game']));
  expect(times('/night.webm')).toBe(3);
  await settle(library.later.load());
  expect(times('/night.webm')).toBe(4);
  expect(library.buffers.has('night')).toBe(true);
});

it.each([
  ['webm', true, ['/cal', 'm.webm']],
  ['m4a', false, ['/cal', 'm.m4a']],
] as const)(
  'un bucle en %s se queda comprimido, y cada parte se descodifica cuando hace falta',
  async (format, plays, texts) => {
    opus = plays;
    const library = new Library(set());
    await library.load();
    const reel = library.reels.get('calm')!;
    expect(reel).toMatchObject({ loop: LOOP, parts: LOOP.parts[format] });
    // Twice: it comes round again.
    for (let i = 0; i < 2; i++)
      expect(await Promise.all([reel.decode(0), reel.decode(1)])).toMatchObject(texts.map((text) => ({ text })));
  },
);

it('un bucle que no mide lo que dicen sus partes no se usa', async () => {
  const { manifest, urls } = set();
  const calm = { ...LOOP, parts: { ...LOOP.parts, webm: [[4, 0.1]] as const } };
  const library = new Library({ manifest: { ...manifest, loops: { calm } }, urls });
  const loaded = library.load();
  await vi.runAllTimersAsync();
  await loaded;
  expect(library.reels.size).toBe(0);
  expect(vi.mocked(console.warn)).toHaveBeenCalledTimes(3);
});

it('de cada archivo solo guarda lo que sus sonidos usan', async () => {
  const library = new Library(set());
  await library.load();
  const second = 10 * Int16Array.BYTES_PER_ELEMENT;
  expect(library.buffers.get('start')!.bytes).toBeGreaterThanOrEqual(second);
  expect(library.buffers.get('start')!.bytes).toBeLessThan(second * 1.5);
  expect(library.buffers.get('night')!.bytes).toBe(0);
  expect(library.buffers.get(SYNTH)!.bytes).toBeGreaterThan(second);
});
