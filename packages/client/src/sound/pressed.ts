/** What is kept at each side of a take, in seconds: played at another speed, the last sample looks at the next ones. */
const MARGIN = 0.0005;
const TOP = 32_767;

interface Piece {
  /** In seconds of the file: what was asked to be kept. */
  from: number;
  to: number;
  /** The sample of the file that comes first here. */
  first: number;
  waves: Int16Array[];
  /** What each step is worth. Each take has its own, so one that is quiet, or too loud to fit, loses nothing. */
  step: number;
}

/**
 * The takes of a file, as a CD keeps them: 16 bits a sample. The browser needs 32 to play them, so each one is unpacked
 * when it is heard. What is lost is 95 dB under the loudest moment of the take, and what no take uses is not kept.
 */
export class Pressed {
  /** What it takes in memory. */
  readonly bytes: number;
  private readonly rate: number;
  private readonly pieces: readonly Piece[];

  constructor(file: AudioBuffer, takes: readonly (readonly [from: number, seconds: number])[]) {
    this.rate = file.sampleRate;
    // Two sounds can share a take.
    const lengths = new Map<number, number>();
    for (const [from, seconds] of takes) lengths.set(from, Math.max(seconds, lengths.get(from) ?? 0));
    this.pieces = [...lengths].map(([from, seconds]) => press(file, from, from + seconds));
    this.bytes = this.pieces.reduce((sum, { waves }) => sum + waves.length * waves[0].byteLength, 0);
  }

  /** Those seconds of the file, ready to play from `offset` on. Null if they are not in one of its takes. */
  cut(from: number, seconds: number): { buffer: AudioBuffer; offset: number } | null {
    const { rate } = this;
    // A take that starts later adds and takes away the same, and it does not always come out even.
    const piece = this.pieces.find((one) => from >= one.from - 1e-6 && from + seconds <= one.to + 1e-6);
    if (!piece) return null;
    const { first, waves, step } = piece;
    const [start, end] = around(rate, from, from + seconds, first, first + waves[0].length);
    const buffer = new AudioBuffer({ length: end - start, numberOfChannels: waves.length, sampleRate: rate });
    waves.forEach((wave, c) => {
      const out = buffer.getChannelData(c),
        skipped = start - first;
      for (let i = 0; i < out.length; i++) out[i] = wave[skipped + i] * step;
    });
    return { buffer, offset: from - start / rate };
  }
}

/** The samples that are needed to play those seconds. */
const around = (rate: number, from: number, to: number, least: number, most: number): [number, number] => [
  Math.max(least, Math.floor((from - MARGIN) * rate)),
  Math.min(most, Math.ceil((to + MARGIN) * rate)),
];

function press(file: AudioBuffer, from: number, to: number): Piece {
  const [first, end] = around(file.sampleRate, from, to, 0, file.length);
  const waves = Array.from({ length: file.numberOfChannels }, (_, c) => file.getChannelData(c).subarray(first, end));
  let top = 0;
  for (const wave of waves) for (const x of wave) top = Math.max(top, Math.abs(x));
  const step = top / TOP || 1;
  return { from, to, first, step, waves: waves.map((wave) => Int16Array.from(wave, (x) => Math.round(x / step))) };
}
