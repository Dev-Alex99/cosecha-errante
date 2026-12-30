import type { Loop, Part } from './sounds.ts';

/** A loop whose file is here, still compressed. */
export interface Reel {
  loop: Loop;
  parts: readonly Part[];
  /** One of its parts, decoded. The caller is the only one that keeps it. */
  decode: (part: number) => Promise<AudioBuffer>;
}

/** How long one part takes to turn into the next, in seconds. */
export const JOIN = 0.02;
/** What is told to start now starts a little later, and then it would not be where it should. In seconds. */
const SOON = 0.05;

/**
 * Both edges of a part, so that added to its neighbours nothing is heard where they meet. It goes from `JOIN` before its
 * place to its end. The last one meets the first, and there it matters most: what is lost when a sound is compressed is
 * not the same on both sides.
 */
function fadeEdges(buffer: AudioBuffer, from: number, step: number): void {
  const [start, end, length] = [from, from + step, JOIN].map((s) => Math.round(s * buffer.sampleRate));
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const wave = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) {
      wave[start + i] *= i / length;
      wave[end + i] *= 1 - i / length;
    }
  }
}

/**
 * Plays a loop part after part, always where it would be if it had never stopped. Whole and decoded, one of 48 s takes
 * 18 MB; this only keeps the part that is heard and the next one: 4.
 */
export class Tape {
  private readonly ctx: BaseAudioContext;
  private readonly reel: Reel;
  private readonly output: AudioNode;
  private readonly origin: number;
  private readonly whole: number;
  /** In seconds of the context. No part starts from here on. */
  private until = 0;
  /** The next part to put in place, counted from the origin and without going back to 0. */
  private next = 0;
  private feeding: Promise<void> | null = null;
  /** The last part in place has been heard. */
  private ended: Promise<void> = Promise.resolve();

  /** `whole`: seconds of a mix made faster than it is heard. There nothing ends until all of it is in place. */
  constructor(
    ctx: BaseAudioContext,
    reel: Reel,
    output: AudioNode,
    { origin, whole }: { origin: number; whole: number },
  ) {
    this.ctx = ctx;
    this.reel = reel;
    this.output = output;
    this.origin = origin;
    this.whole = whole;
  }

  /** Resolves when there is nothing left to put in place: with `whole`, when the mix can be made. */
  run(): Promise<void> {
    this.until = this.whole || Infinity;
    // Here and not in whoever calls: the same promise lasts as long as the music, and each call would leave its own there.
    this.feeding ??= this.feed()
      .catch((cause: unknown) => {
        if (this.whole) throw cause;
        console.warn('La música se paró', cause);
      })
      .finally(() => (this.feeding = null));
    return this.feeding;
  }

  /** From then on nobody hears it. What is already in place plays to its end. */
  halt(at: number): void {
    this.until = this.whole || at;
  }

  private async feed(): Promise<void> {
    const { ctx, reel, origin } = this;
    const step = reel.loop.seconds / reel.parts.length;
    for (;;) {
      this.next = Math.max(this.next, Math.floor((ctx.currentTime - origin) / step), 0);
      const part = this.next % reel.parts.length,
        start = origin + this.next * step - JOIN;
      if (start >= this.until) return;
      const buffer = await reel.decode(part);
      const late = Math.max(0, ctx.currentTime + SOON - start);
      this.next++;
      if (late >= step) continue;
      const before = this.ended;
      this.ended = this.place(buffer, reel.parts[part][1] - JOIN, step, start, late);
      if (!this.whole) await before;
    }
  }

  private place(buffer: AudioBuffer, from: number, step: number, start: number, late: number): Promise<void> {
    fadeEdges(buffer, from, step);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.output);
    // Between two samples the browser would make up the wave, and lose the highest notes.
    const whole = (seconds: number): number => Math.round(seconds * buffer.sampleRate) / buffer.sampleRate;
    source.start(whole(start + late), whole(from + late), whole(step + JOIN - late));
    return new Promise((resolve) => source.addEventListener('ended', () => resolve(), { once: true }));
  }
}
