import type { Wave } from './page.ts';

/** Of every wave here, in samples per second. */
export const RATE = 48_000;
type Samples = Float32Array<ArrayBufferLike>;

export const toDb = (value: number): number => 20 * Math.log10(Math.max(value, 1e-9));

export function channelsOf({ data, channels }: Wave): Float32Array[] {
  const bytes = Buffer.from(data, 'base64');
  const all = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const { length } = all;
  return Array.from({ length: channels }, (_, i) => all.slice((i * length) / channels, ((i + 1) * length) / channels));
}

interface Biquad {
  b: readonly [number, number, number];
  a: readonly [number, number];
}

function filter(x: Samples, { b, a }: Biquad): Float32Array {
  const y = new Float32Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const out = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2;
    [x2, x1, y2, y1] = [x1, x[i], y1, out];
    y[i] = out;
  }
  return y;
}

/** How the ear weighs each frequency, from the standard ITU-R BS.1770, at 48 kHz. */
const EAR: readonly Biquad[] = [
  { b: [1.53512485958697, -2.69169618940638, 1.19839281085285], a: [-1.69065929318241, 0.73248077421585] },
  { b: [1, -2, 1], a: [-1.99004745483398, 0.99007225036621] },
];

/** The energy of each stretch of a wave, as it is heard. */
function stretches(channels: readonly Samples[], seconds: number, step: number): number[] {
  const size = Math.round(seconds * RATE),
    hop = Math.round(step * RATE);
  const heard = channels.map((channel) => EAR.reduce<Samples>(filter, channel));
  const out: number[] = [];
  for (let from = 0; from === 0 || from + size <= heard[0].length; from += hop) {
    let energy = 0;
    for (const channel of heard) for (const x of channel.subarray(from, from + size)) energy += x * x;
    out.push(energy / size);
  }
  return out;
}
const loudnessOf = (energy: number): number => -0.691 + 10 * Math.log10(Math.max(energy, 1e-12));
const mean = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);

/** The loudest 100 ms, in LUFS. The usual measure does not work for what lasts less than 0.4 s. */
export const loudest = (channels: readonly Samples[]): number =>
  loudnessOf(Math.max(...stretches(channels, 0.1, 0.01)));

/** The whole of it, in LUFS, without counting the silences. */
export function loudness(channels: readonly Samples[]): number {
  const all = stretches(channels, 0.4, 0.1).filter((energy) => loudnessOf(energy) > -70);
  const gate = loudnessOf(mean(all)) - 10;
  return loudnessOf(mean(all.filter((energy) => loudnessOf(energy) > gate)));
}

/** The highest point of the wave, also between samples, in dB. */
export function truePeak(channels: readonly Samples[]): number {
  const REACH = 12;
  // Where the wave is between two samples, a quarter at a time.
  const between = [0.25, 0.5, 0.75].map((part) =>
    Array.from({ length: REACH * 2 }, (_, i) => {
      const x = i - REACH + 1 - part;
      return (Math.sin(Math.PI * x) / (Math.PI * x)) * Math.cos((Math.PI * x) / (2 * REACH)) ** 2;
    }),
  );
  let peak = 0;
  for (const x of channels) {
    for (const value of x) peak = Math.max(peak, Math.abs(value));
    const near = peak * 0.7;
    for (let i = REACH; i < x.length - REACH; i++) {
      // Only next to what is already high can there be something higher.
      if (Math.abs(x[i]) < near && Math.abs(x[i + 1]) < near) continue;
      for (const weights of between) {
        let value = 0;
        for (let k = 0; k < weights.length; k++) value += weights[k] * x[i - REACH + 1 + k];
        peak = Math.max(peak, Math.abs(value));
      }
    }
  }
  return toDb(peak);
}

/** From 100 Hz to 11 kHz, by thirds of an octave. */
const THIRDS = Array.from({ length: 21 }, (_, i) => 1000 * 2 ** ((i - 10) / 3));

function bandsOf(channels: readonly Samples[]): number[] {
  return THIRDS.map((centre) => {
    const w = (2 * Math.PI * centre) / RATE,
      side = Math.sin(w) / (2 * 4.318),
      whole = 1 + side;
    const band: Biquad = { b: [side / whole, 0, -side / whole], a: [(-2 * Math.cos(w)) / whole, (1 - side) / whole] };
    let energy = 1e-12;
    for (const channel of channels) for (const x of filter(filter(channel, band), band)) energy += x * x;
    return energy;
  });
}

/** In how many thirds of an octave the first one is at least 6 dB over the second. With two, it is told apart. */
export function standsOut(channels: readonly Samples[], rest: readonly Samples[]): number {
  const [one, other] = [bandsOf(channels), bandsOf(rest)];
  return one.filter((energy, i) => 10 * Math.log10(energy / other[i]) >= 6).length;
}

/**
 * The jump of the wave where a loop goes back to its start, next to how much it usually moves from a sample to the next.
 * Around 1 it cannot be told from the rest.
 */
export function joinOf(channels: readonly Samples[], from: number, to: number): number {
  const [start, end] = [from, to].map((seconds) => Math.round(seconds * RATE));
  return Math.max(
    ...channels.map((x) => {
      const jump = Math.abs(x[start] - x[end - 1]);
      let moves = 0;
      const NEAR = 2400;
      for (let i = 1; i < NEAR; i++)
        moves += (x[start + i] - x[start + i - 1]) ** 2 + (x[end - i] - x[end - i - 1]) ** 2;
      return jump / (3 * Math.sqrt(moves / (2 * NEAR)) + 1e-6);
    }),
  );
}

export function wav(channels: readonly Samples[]): Buffer {
  const { length } = channels[0],
    size = length * channels.length * 2;
  const out = Buffer.alloc(44 + size);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + size, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(channels.length, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * channels.length * 2, 28);
  out.writeUInt16LE(channels.length * 2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(size, 40);
  let at = 44;
  for (let i = 0; i < length; i++)
    for (const channel of channels)
      at = out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channel[i])) * 32767), at);
  return out;
}
