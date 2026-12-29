import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Library, type RecordedSet } from '../src/sound/library.ts';
import type { Loop, Sound } from '../src/sound/sounds.ts';
import { STAND_IN, SYNTH } from '../src/sound/synth.ts';

vi.mock('../src/sound/synth.ts', async (original) => ({
  ...(await original<typeof import('../src/sound/synth.ts')>()),
  synthesize: () => Promise.resolve({ made: true }),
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

const FILES = ['start', 'night', 'calm'];
const set = (sounds: RecordedSet['manifest']['sounds'] = { hit: HIT }): RecordedSet => ({
  manifest: { files: FILES, sounds, loops: { calm: LOOP } },
  urls: Object.fromEntries(
    FILES.flatMap((file) => ['webm', 'm4a'].map((ext) => [`${file}.${ext}`, `/${file}.${ext}`])),
  ),
});

let asked: string[];
/** Those that the browser could not give from what it kept. */
let fresh: string[];
let opus: boolean;
let silent: boolean;
/** How many times each address fails before it answers. */
let failures: Record<string, number>;

beforeEach(() => {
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
        return Promise.resolve({ text, duration: text === 'probe' && silent ? 0 : 4 });
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('primero lo del menú y, al empezar una partida, el resto una sola vez y en su orden', async () => {
  const library = new Library(set());
  const arrived: string[] = [];
  library.onArrive = (file) => void arrived.push(file);
  await library.load(false);
  expect(asked).toEqual(['/start.webm']);
  await library.load(true);
  await library.load(true);
  await library.load(false);
  expect(asked).toEqual(['/start.webm', '/night.webm', '/calm.webm']);
  expect(arrived).toEqual([SYNTH, STAND_IN, ...FILES]);
  expect([...library.buffers.keys()]).toEqual([SYNTH, 'start', 'night']);
  expect([...library.reels.keys()]).toEqual(['calm']);
});

it.each([
  ['no se puede leer', () => (opus = false)],
  ['se lee vacío', () => (silent = true)],
])('donde Opus %s, pide AAC', async (_, breakIt) => {
  breakIt();
  await new Library(set()).load(true);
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
  await none.load(true);
  expect(asked).toEqual([]);
  expect([...none.buffers.keys()]).toEqual([SYNTH]);
  const all = new Library(set(Object.fromEntries(Object.keys(none.sounds).map((name) => [name, HIT]))));
  await all.load(false);
  expect([...all.buffers.keys()]).toEqual(['start']);
});

it('mientras un sonido grabado no llega se oye el que hace el juego, que luego se olvida', async () => {
  const library = new Library(set({ hit: HIT, boom: { ...HIT, pack: 'night' }, victory: { ...HIT, pack: 'night' } }));
  await library.load(false);
  expect(library.buffers.has(STAND_IN)).toBe(true);
  expect(library.soundOf('hit')).toEqual(HIT);
  expect(library.soundOf('boom')).toMatchObject({ pack: STAND_IN });
  // The game does not make this one: until its file is here, nothing is heard.
  expect(library.soundOf('victory')?.pack).toBe('night');
  expect(library.soundOf('kill')?.pack).toBe(SYNTH);
  expect(library.soundOf('accept')).toBeUndefined();
  await library.load(true);
  expect(library.soundOf('boom')?.pack).toBe('night');
  expect(library.buffers.has(STAND_IN)).toBe(false);
});

it('si un archivo falla lo pide otras dos veces, y luego sigue con los demás', async () => {
  failures = { '/start.webm': 2, '/night.webm': 9, '/calm.webm': 1 };
  const library = new Library(set());
  const loaded = library.load(true);
  await vi.advanceTimersByTimeAsync(1999);
  expect(asked).toEqual(['/start.webm']);
  await vi.advanceTimersByTimeAsync(1);
  expect(asked).toHaveLength(2);
  await vi.runAllTimersAsync();
  await loaded;
  const times = (url: string): number => asked.filter((one) => one === url).length;
  expect([times('/start.webm'), times('/night.webm'), times('/calm.webm')]).toEqual([3, 3, 2]);
  // The browser may have kept it as it came the first time.
  expect(fresh).toEqual(['/start.webm', '/start.webm', '/night.webm', '/night.webm', '/calm.webm']);
  expect([...library.buffers.keys()]).toEqual([SYNTH, 'start']);
  expect([...library.reels.keys()]).toEqual(['calm']);
  expect(vi.mocked(console.warn).mock.calls.map(([text]) => String(text))).toEqual([expect.stringContaining('night')]);
});

it.each([
  ['webm', true, ['/cal', 'm.webm']],
  ['m4a', false, ['/cal', 'm.m4a']],
] as const)(
  'un bucle en %s se queda comprimido, y cada parte se descodifica cuando hace falta',
  async (format, plays, texts) => {
    opus = plays;
    const library = new Library(set());
    await library.load(true);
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
  const loaded = library.load(true);
  await vi.runAllTimersAsync();
  await loaded;
  expect(library.reels.size).toBe(0);
  expect(vi.mocked(console.warn)).toHaveBeenCalledOnce();
});
