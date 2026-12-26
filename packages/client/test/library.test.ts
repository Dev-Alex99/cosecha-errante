import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Library, type RecordedSet } from '../src/sound/library.ts';
import type { Loop, Sound } from '../src/sound/sounds.ts';
import { SYNTH } from '../src/sound/synth.ts';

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
const LOOP: Loop = { group: 'music', gain: 0, scenes: ['day'], from: 1, to: 3, beat: 0 };

const FILES = ['start', 'night', 'calm'];
const set = (sounds: RecordedSet['manifest']['sounds'] = { hit: HIT }): RecordedSet => ({
  manifest: { files: FILES, sounds, loops: { calm: LOOP } },
  urls: Object.fromEntries(
    FILES.flatMap((file) => ['webm', 'm4a'].map((ext) => [`${file}.${ext}`, `/${file}.${ext}`])),
  ),
});

/** 4 s at a thousand samples a second, each one worth its place. */
const wave = (): Float32Array => Float32Array.from({ length: 4000 }, (_, i) => i);
let asked: string[];
let opus: boolean;
let silent: boolean;
/** How many times each address fails before it answers. */
let failures: Record<string, number>;

beforeEach(() => {
  asked = [];
  opus = true;
  silent = false;
  failures = {};
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', (url: string) => {
    const probe = url.startsWith('data:');
    if (!probe) asked.push(url);
    const fails = (failures[url] ?? 0) > 0;
    if (fails) failures[url]--;
    return Promise.resolve({ ok: !fails, status: 503, arrayBuffer: () => Promise.resolve(probe ? 'probe' : url) });
  });
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData(bytes: string) {
        if (bytes === 'probe' && !opus) return Promise.reject(new Error('no opus'));
        const data = [wave(), wave()];
        return Promise.resolve({
          url: bytes,
          duration: bytes === 'probe' && silent ? 0 : 4,
          sampleRate: 1000,
          numberOfChannels: 2,
          getChannelData: (c: number) => data[c],
        });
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
  expect(arrived).toEqual([SYNTH, ...FILES]);
  expect([...library.buffers.keys()]).toEqual(arrived);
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

it('si un archivo falla lo pide otras dos veces, y luego sigue con los demás', async () => {
  failures = { '/start.webm': 2, '/night.webm': 9 };
  const library = new Library(set());
  const loaded = library.load(true);
  await vi.advanceTimersByTimeAsync(1999);
  expect(asked).toEqual(['/start.webm']);
  await vi.advanceTimersByTimeAsync(1);
  expect(asked).toHaveLength(2);
  await vi.runAllTimersAsync();
  await loaded;
  const times = (url: string): number => asked.filter((one) => one === url).length;
  expect([times('/start.webm'), times('/night.webm'), times('/calm.webm')]).toEqual([3, 3, 1]);
  expect([...library.buffers.keys()]).toEqual([SYNTH, 'start', 'calm']);
  expect(vi.mocked(console.warn).mock.calls.map(([text]) => String(text))).toEqual([expect.stringContaining('night')]);
});

it('el final de un bucle se convierte poco a poco en lo que hay justo antes de su principio', async () => {
  const library = new Library(set());
  await library.load(true);
  for (const channel of [0, 1]) {
    const loop = library.buffers.get('calm')!.getChannelData(channel);
    // From 1 to 3 s. After its last sample comes the number 1000 again.
    expect(loop[2999]).toBe(999);
    expect(loop[2990]).toBeCloseTo(2990 - 2000 * 0.55);
    expect(loop[2980]).toBeCloseTo(2980 - 2000 * 0.05);
    expect([loop[2979], loop[3000], loop[1000]]).toEqual([2979, 3000, 1000]);
  }
  expect(library.buffers.get('start')!.getChannelData(0)).toEqual(wave());
});
