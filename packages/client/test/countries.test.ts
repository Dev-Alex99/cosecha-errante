import { beforeEach, expect, it, vi } from 'vitest';
import type { TextureSource } from 'pixi.js';
import { Biome } from '@ce/shared';
import type { Assets } from '../src/art/atlas.ts';
import { ANNEX, SHELL_PICTURE, TILE } from '../src/art/biomes/places.ts';
import type { Order, Painted } from '../src/art/biomes/worker.ts';
import { blank } from '../src/art/pixels.ts';
import { RETRIES } from '../src/download.ts';
import { Countries, LINGERS, stampsOf } from '../src/render/countries.ts';
import { BIOME_CARDS } from '../src/entities/biomes/index.ts';

const { Forest, Volcano, Ice } = Biome;
const stamp = { picture: blank(1, 1), left: 0, top: 0 };
const dropped: unknown[] = [];
const assets = {
  add: () => ({}) as TextureSource,
  drop: (source: TextureSource) => void dropped.push(source),
  stamps: () => [stamp, stamp],
} as unknown as Assets;
const painted = (order: Order): Painted => ({
  biome: order.biome,
  land: blank(TILE, TILE),
  shell: blank(SHELL_PICTURE.width, SHELL_PICTURE.height),
  wave: new Float32Array([1, 2, 3, 4]),
  clouds: Object.assign(blank(256, 256), { data: new Uint8ClampedArray(256 * 256 * 4).fill(9) }),
});

/** What each part of the way does, in order. */
let done: string[] = [];
beforeEach(() => {
  done = [];
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal(
    'AudioBuffer',
    class {
      heard: number[] = [];
      copyToChannel(wave: Float32Array) {
        this.heard = [...wave];
      }
    },
  );
  return () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  };
});

function shop({ load = () => Promise.resolve({}), paint = (order: Order) => Promise.resolve(painted(order)) } = {}) {
  return new Countries(assets, {
    load: (name: string) => {
      done.push(`load ${name}`);
      return load() as never;
    },
    paint: (order) => {
      done.push('paint');
      return paint(order);
    },
    send: () => void done.push('send'),
  });
}

it('nada se pide hasta que la bestia va a andar por allí, y se pide una sola vez', async () => {
  const countries = shop();
  await countries.load();
  expect(done).toEqual([]);
  expect(countries.get(Forest)).toBeNull();
  for (let frame = 0; frame < 5; frame++) countries.want(Forest);
  await vi.runAllTimersAsync();
  expect(done).toEqual(['load forest', 'send', 'paint', 'send', 'send']);
  const { leg, tail, shell } = countries.get(Forest)!;
  expect([leg, tail].map(({ frame }) => [frame.width, frame.height])).toEqual(
    [ANNEX.leg, ANNEX.tail].map(({ width, height }) => [width, height]),
  );
  // In the picture of the shell, so that the beast is one draw call.
  expect([leg.source, tail.source]).toEqual([shell, shell]);
  expect((countries.clouds.resource as Uint8Array)[0]).toBe(9);
  expect(countries.airs()).toMatchObject([{ name: 'leaves', buffer: { heard: [1, 2, 3, 4] }, gain: -9, meadow: true }]);
  countries.want(Forest);
  await countries.load();
  expect(done).toHaveLength(5);
});

it('las dos imágenes grandes no llegan a la tarjeta gráfica en el mismo cuadro', async () => {
  const countries = shop();
  countries.want(Forest);
  await vi.advanceTimersByTimeAsync(0);
  expect(done.filter((one) => one === 'send')).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(31);
  expect(done.filter((one) => one === 'send')).toHaveLength(2);
  expect(countries.get(Forest)).toBeNull();
  await vi.advanceTimersByTimeAsync(31);
  expect(countries.get(Forest)).not.toBeNull();
});

it.each(['load', 'paint'] as const)('si falla (%s) se vuelve a intentar, y mientras tanto no está', async (step) => {
  let failures = 1;
  const fails = <T>(value: T): Promise<T> =>
    failures-- > 0 ? Promise.reject(new Error('no')) : Promise.resolve(value);
  const countries = shop(
    step === 'load' ? { load: () => fails({}) } : { paint: (order: Order) => fails(painted(order)) },
  );
  countries.want(Forest);
  await vi.advanceTimersByTimeAsync(RETRIES[0] - 1);
  expect(countries.get(Forest)).toBeNull();
  await vi.advanceTimersByTimeAsync(200);
  expect(countries.get(Forest)).not.toBeNull();
});

it('si nadie consigue pintarlo, cada intento no deja otra textura en la tarjeta gráfica', async () => {
  const countries = shop({ paint: () => Promise.reject(new Error('no')) });
  countries.want(Forest);
  await vi.advanceTimersByTimeAsync(60_000);
  // At each moment of the game what was given up is asked for again.
  void countries.load();
  await vi.advanceTimersByTimeAsync(60_000);
  const count = (step: string): number => done.filter((one) => one.startsWith(step)).length;
  expect(count('paint')).toBe(2 * (RETRIES.length + 1));
  expect([count('load'), count('send')]).toEqual([1, 1]);
});

it('lo que se dio por perdido se vuelve a pedir cuando la partida lo dice', async () => {
  let works = false;
  const countries = shop({ load: () => (works ? Promise.resolve({}) : Promise.reject(new Error('no'))) });
  countries.want(Forest);
  await vi.advanceTimersByTimeAsync(60_000);
  const asked = done.length;
  countries.want(Forest);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(done).toHaveLength(asked);
  works = true;
  void countries.load();
  await vi.advanceTimersByTimeAsync(200);
  expect(countries.get(Forest)).not.toBeNull();
});

it('la etapa que viene se trae después de la de ahora, y la que quedó atrás se suelta', async () => {
  const countries = shop();
  countries.want(Forest, [Volcano]);
  await vi.runAllTimersAsync();
  expect(done.filter((one) => one.startsWith('load'))).toEqual(['load forest', 'load volcano']);
  const { land, shell } = countries.get(Forest)!;
  const here = (): boolean[] => [Forest, Volcano].map((id) => countries.get(id) !== null);
  // It crosses to the next one, which knows nothing of the one after.
  countries.tidy(100, Forest, Forest);
  countries.want(Volcano);
  countries.tidy(200, Forest, Volcano);
  countries.tidy(200 + LINGERS, Volcano, Volcano);
  expect(here()).toEqual([true, true]);
  dropped.length = 0;
  countries.tidy(200.1 + LINGERS, Volcano, Volcano);
  expect(here()).toEqual([false, true]);
  expect([land.destroyed, shell.destroyed, dropped.length]).toEqual([true, true, 1]);
  expect(countries.airs()).toHaveLength(1);
  // Once.
  countries.tidy(300, Volcano, Volcano);
  expect(dropped).toHaveLength(1);
  // What is wanted stays, though it is not on the screen yet.
  for (const time of [1e3, 2e3, 3e3]) countries.tidy(time, null, null);
  expect(here()).toEqual([false, true]);
  // Another journey starts where the first one did.
  countries.want(Volcano, [Forest]);
  await vi.runAllTimersAsync();
  expect(here()).toEqual([true, true]);
  expect(countries.get(Forest)!.land.destroyed).toBe(false);
  // With its drawings, which had also gone.
  expect(done.filter((one) => one === 'load forest')).toHaveLength(2);
  // And it waits there, however long it takes to get to it.
  for (const time of [4e3, 5e3, 6e3]) countries.tidy(time, Volcano, Volcano);
  expect(here()).toEqual([true, true]);
  expect(countries.get(Ice)).toBeNull();
});

it('lo que crece en el caparazón es lo que dice su ficha', () => {
  const card = BIOME_CARDS[Forest];
  const { small, rim, fixed } = stampsOf(card, assets);
  expect(small.map(({ many }) => many)).toEqual(card.small.map(([, many]) => many));
  expect(rim).toHaveLength(2);
  // The roots of the heart, always.
  expect(fixed[0]).toMatchObject({ x: 0, y: 6 });
  expect(fixed).toHaveLength(1 + card.fixed.reduce((sum, { places }) => sum + places.length, 0));
});
