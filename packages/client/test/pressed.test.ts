import { beforeEach, expect, it, vi } from 'vitest';
import { Pressed } from '../src/sound/pressed.ts';

const RATE = 48_000;

/** What the browser gives, as far as it matters here. */
class Buffer {
  readonly sampleRate = RATE;
  readonly length: number;
  readonly numberOfChannels: number;
  private readonly waves: Float32Array[];
  constructor({ length, numberOfChannels = 1 }: AudioBufferOptions) {
    this.length = length;
    this.numberOfChannels = numberOfChannels;
    this.waves = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
  }
  getChannelData(channel: number): Float32Array {
    return this.waves[channel];
  }
}
beforeEach(() => void vi.stubGlobal('AudioBuffer', Buffer));

/** Of `seconds`, in which each channel is another note and nothing is the same twice. */
function recording(seconds: number, height: number, channels = 1): AudioBuffer {
  const buffer = new Buffer({ length: seconds * RATE, numberOfChannels: channels, sampleRate: RATE });
  for (let c = 0; c < channels; c++)
    buffer
      .getChannelData(c)
      .forEach((_, i, wave) => (wave[i] = height * Math.sin(i * (0.05 + c * 0.01)) * Math.cos(i * 1e-5)));
  return buffer as unknown as AudioBuffer;
}

/** The farthest it is from what was recorded, with a bit more at each side, for what is asked for there. */
function worst(whole: AudioBuffer, pressed: Pressed, from: number, seconds: number): number {
  const { buffer, offset } = pressed.cut(from, seconds)!;
  const shift = Math.round((from - offset) * RATE);
  let error = 0;
  for (let c = 0; c < whole.numberOfChannels; c++) {
    const [was, is] = [whole.getChannelData(c), buffer.getChannelData(c)];
    for (let i = Math.floor(from * RATE) - 1; i <= Math.ceil((from + seconds) * RATE) + 1; i++)
      if (i >= 0 && i < was.length) error = Math.max(error, Math.abs(was[i] - is[i - shift]));
  }
  return error;
}

it.each([
  ['bajo', 0.01],
  ['al máximo', 1],
  ['más alto de lo que cabe', 2.3],
])('un sonido %s sale como entró, sin más diferencia que la de un CD', async (_, height) => {
  const whole = recording(2, height);
  const pressed = await Pressed.of(whole, [
    [0, 0.5],
    [1.2, 0.8],
  ]);
  expect(worst(whole, pressed, 0, 0.5)).toBeLessThan(height / 60_000);
  expect(worst(whole, pressed, 1.2, 0.8)).toBeLessThan(height / 60_000);
  // One that comes late starts further on.
  expect(worst(whole, pressed, 1.7, 0.3)).toBeLessThan(height / 60_000);
});

it('cada canal es el suyo', async () => {
  const whole = recording(1, 0.5, 2);
  expect(worst(whole, await Pressed.of(whole, [[0.2, 0.3]]), 0.2, 0.3)).toBeLessThan(1e-5);
});

it('empieza en el mismo punto, aunque caiga entre dos muestras', async () => {
  const pressed = await Pressed.of(recording(1, 0.5), [[0.300007, 0.2]]);
  const { offset } = pressed.cut(0.300007, 0.2)!;
  const part = (seconds: number): number => (seconds * RATE) % 1;
  expect(part(offset)).toBeCloseTo(part(0.300007), 4);
});

it('solo guarda las tomas, una vez cada una y a dos bytes la muestra', async () => {
  const pressed = await Pressed.of(recording(10, 0.5), [
    [1, 0.5],
    [4, 0.5],
    // Two sounds that share a take.
    [4, 0.5],
  ]);
  expect(pressed.bytes).toBeGreaterThanOrEqual(RATE * 2);
  expect(pressed.bytes).toBeLessThan(RATE * 2 * 1.01);
});

it('no da más de lo que se pide', async () => {
  const { buffer } = (await Pressed.of(recording(5, 0.5), [[1, 3]])).cut(3.9, 0.1)!;
  expect(buffer.length).toBeLessThan(0.11 * RATE);
});

it('de lo que no es de ninguna toma no hay nada', async () => {
  const pressed = await Pressed.of(recording(5, 0.5), [[1, 1]]);
  expect(pressed.cut(3, 0.5)).toBeNull();
  expect(pressed.cut(1.5, 1)).toBeNull();
  expect(pressed.cut(0.5, 0.6)).toBeNull();
});

it('el silencio también se guarda', async () => {
  const { buffer } = (await Pressed.of(recording(1, 0), [[0, 0.5]])).cut(0, 0.5)!;
  expect(buffer.getChannelData(0).every((x) => x === 0)).toBe(true);
});

it('un archivo largo no para el juego: entre toma y toma le deja seguir', async () => {
  /** Whether it is all done before the browser can do anything else. */
  const atOnce = async (perLook: number): Promise<boolean> => {
    let now = 0,
      done = false;
    vi.spyOn(performance, 'now').mockImplementation(() => (now += perLook));
    const pressed = Pressed.of(recording(1, 0.5), [
      [0, 0.1],
      [0.5, 0.1],
    ]).then(() => (done = true));
    for (let i = 0; i < 100; i++) await Promise.resolve();
    const soon = done;
    await pressed;
    return soon;
  };
  expect(await atOnce(5)).toBe(false);
  expect(await atOnce(1)).toBe(true);
  vi.restoreAllMocks();
});

it('donde cada cuadro tarda mucho, deja seguir menos veces: si no, los sonidos no llegarían', async () => {
  let breaths = 0;
  const Native = MessageChannel;
  vi.stubGlobal(
    'MessageChannel',
    class extends Native {
      constructor() {
        super();
        breaths++;
      }
    },
  );
  const breathsAt = async (times: number[]): Promise<number> => {
    breaths = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => times.shift()!);
    await Pressed.of(
      recording(1, 0.5),
      [0, 1, 2, 3].map((i) => [i * 0.2, 0.1] as const),
    );
    return breaths;
  };
  // It starts, looks before each take, and looks again after each breath. This one takes 100 ms, and the next one, 1.
  // However long it takes, the game does not stop for more than 12.
  expect(await breathsAt([0, 0, 5, 105, 116, 116])).toBe(1);
  expect(await breathsAt([0, 0, 5, 105, 118, 119, 120])).toBe(2);
  expect(await breathsAt([0, 0, 5, 6, 11, 12, 17, 18])).toBe(3);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
