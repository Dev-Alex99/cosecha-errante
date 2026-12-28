import { beforeEach, expect, it, vi } from 'vitest';
import type { Loop, Part } from '../src/sound/sounds.ts';
import { JOIN, Tape, type Reel } from '../src/sound/tape.ts';

// While somebody listens: the clock runs, decoding takes time and what has been heard ends. The mix itself is heard in
// a real browser, in `scripts/sound.test.ts`.

const RATE = 1000;
const LEAD = 0.1;
/** Of each part, in seconds. The loop has three. */
const STEP = 4;
const PARTS: Part[] = Array.from({ length: 3 }, () => [1, LEAD]);
const LOOP = { seconds: 3 * STEP } as Loop;

let now: number;
/** What was put in place: which part, when, from where and for how long. */
let placed: { part: number; at: number; from: number; lasts: number; wave: Float32Array }[];
let decoded: number[];
/** What each decoding waits for. */
let wait: () => Promise<void>;
let endings: { at: number; end: () => void }[];

const ctx = {
  get currentTime() {
    return now;
  },
  createBufferSource() {
    const source = {
      buffer: null as unknown as { part: number; wave: Float32Array },
      connect() {},
      start(at: number, from: number, lasts: number) {
        placed.push({ part: source.buffer.part, at, from, lasts, wave: source.buffer.wave });
        endings.push({ at: at + lasts, end: () => source.end() });
      },
      end() {},
      addEventListener(_: string, end: () => void) {
        source.end = end;
      },
    };
    return source;
  },
} as unknown as BaseAudioContext;

const reel: Reel = {
  loop: LOOP,
  parts: PARTS,
  async decode(part) {
    decoded.push(part);
    await wait();
    const wave = new Float32Array((LEAD + STEP + 0.05) * RATE).fill(1);
    return { part, wave, sampleRate: RATE, numberOfChannels: 1, getChannelData: () => wave } as unknown as AudioBuffer;
  },
};

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
/** The clock gets there, and everything heard by then has ended. */
async function listenUntil(time: number): Promise<void> {
  for (;;) {
    await settle();
    const next = endings.toSorted((a, b) => a.at - b.at).find(({ at }) => at <= time);
    if (!next) break;
    now = Math.max(now, next.at);
    endings.splice(endings.indexOf(next), 1);
    next.end();
  }
  now = time;
  await settle();
}
const tape = (whole = 0): Tape => new Tape(ctx, reel, {} as AudioNode, { origin: 10, whole });

beforeEach(() => {
  now = 10;
  placed = [];
  decoded = [];
  endings = [];
  wait = () => Promise.resolve();
});

it('solo tiene preparadas la parte que suena y la siguiente, y al final vuelve a la primera', async () => {
  void tape().run();
  await listenUntil(10.1);
  expect(placed.map(({ part }) => part)).toEqual([0, 1]);
  await listenUntil(10 + 4.5 * STEP);
  expect(placed.map(({ part }) => part)).toEqual([0, 1, 2, 0, 1, 2]);
  // Each one from a little before its place, over the end of the one before.
  for (const [i, { at, from, lasts }] of placed.entries()) {
    if (i === 0) continue;
    expect(at).toBeCloseTo(10 + i * STEP - JOIN);
    expect(from).toBeCloseTo(LEAD - JOIN);
    expect(lasts).toBeCloseTo(STEP + JOIN);
  }
});

it('donde una parte se convierte en la siguiente, las dos suman lo mismo que una', async () => {
  void tape().run();
  await listenUntil(10.1);
  const [one, two] = placed;
  const samples = JOIN * RATE;
  for (let i = 0; i < samples; i++)
    expect(one.wave[(LEAD + STEP) * RATE - samples + i] + two.wave[LEAD * RATE - samples + i]).toBeCloseTo(1);
  expect(one.wave[LEAD * RATE + 1]).toBe(1);
});

it('empieza por donde iría si hubiera sonado desde el principio', async () => {
  now = 10 + 4 * STEP + 1;
  void tape().run();
  await settle();
  const [{ part, at, from, lasts }] = placed;
  expect(part).toBe(1);
  // Nothing is decoded that would not be heard.
  expect(decoded[0]).toBe(1);
  // What is heard at one moment is always the same place of the loop.
  expect(at - from).toBeCloseTo(10 + 4 * STEP - LEAD);
  expect(at).toBeGreaterThan(now);
  expect(at + lasts).toBeCloseTo(10 + 5 * STEP);
});

it('si descodificar tarda más de lo que dura la parte, se la salta en vez de retrasar las demás', async () => {
  wait = () => {
    if (decoded.length === 1) now += STEP + 1;
    return Promise.resolve();
  };
  void tape().run();
  await settle();
  expect(decoded.slice(0, 2)).toEqual([0, 1]);
  expect(placed[0]).toMatchObject({ part: 1 });
  expect(placed[0].at - placed[0].from).toBeCloseTo(10 + STEP - LEAD);
});

it('cuando nadie lo oye deja de descodificar, y si vuelve sigue donde toca', async () => {
  const one = tape();
  const done = one.run();
  await listenUntil(11);
  one.halt(12);
  await listenUntil(10 + 2.5 * STEP);
  await done;
  expect(decoded).toEqual([0, 1]);
  void one.run();
  await settle();
  expect(placed.slice(2).map(({ part }) => part)).toEqual([2, 0]);
});

it('si vuelve antes de haberse callado del todo, no suena dos veces', async () => {
  const one = tape();
  void one.run();
  await listenUntil(11);
  one.halt(12);
  void one.run();
  await listenUntil(10 + 2.5 * STEP);
  expect(placed.map(({ part }) => part)).toEqual([0, 1, 2, 0]);
});

it('en una mezcla que nadie oye mientras se hace, pone de una vez todo lo que cabe', async () => {
  now = 0;
  await new Tape(ctx, reel, {} as AudioNode, { origin: 0, whole: 2.5 * STEP }).run();
  expect(placed.map(({ part }) => part)).toEqual([0, 1, 2]);
});

it('mientras se apaga poco a poco sigue sonando, aunque empiece otra parte', async () => {
  const one = tape();
  void one.run();
  await listenUntil(11);
  one.halt(10 + 2.5 * STEP);
  await listenUntil(10 + 5 * STEP);
  expect(placed.map(({ part }) => part)).toEqual([0, 1, 2]);
});

it('en una mezcla que nadie oye, apagarlo antes de tiempo no la deja a medias', async () => {
  now = 0;
  const one = new Tape(ctx, reel, {} as AudioNode, { origin: 0, whole: 2.5 * STEP });
  const done = one.run();
  one.halt(1);
  await done;
  expect(placed).toHaveLength(3);
});

it('si una parte no se puede leer, la música para y lo dice una vez; la siguiente escena lo vuelve a intentar', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const one = tape();
  wait = () => Promise.reject(new Error('broken'));
  const first = one.run();
  // While it lasts it is the same one, whoever asks: nothing piles up.
  expect(one.run()).toBe(first);
  await first;
  expect(warn).toHaveBeenCalledOnce();
  wait = () => Promise.resolve();
  void one.run();
  await settle();
  expect(placed.map(({ part }) => part)).toEqual([0, 1]);
  warn.mockRestore();
});

it('si pasa en una mezcla que nadie oye, falla: no se puede medir', async () => {
  wait = () => Promise.reject(new Error('broken'));
  await expect(new Tape(ctx, reel, {} as AudioNode, { origin: 0, whole: 100 }).run()).rejects.toThrow('broken');
});
