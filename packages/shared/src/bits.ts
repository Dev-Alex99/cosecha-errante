/** Numbers one after another, each one with only the bits it needs. The other end reads them in the same order. */
export class BitWriter {
  private readonly bytes: Uint8Array;
  private at = 0;

  constructor(size: number) {
    this.bytes = new Uint8Array(size);
  }

  /** Back to the start, to write over what there was. */
  restart(): void {
    this.at = 0;
  }

  /** A whole number of up to 32 bits. One that does not fit stays at the nearest that does, and spoils no other. */
  put(value: number, bits: number): void {
    const n = Math.max(0, Math.min(2 ** bits - 1, value));
    for (let left = bits; left > 0;) {
      const i = this.at >> 3,
        free = 8 - (this.at & 7),
        now = Math.min(free, left);
      left -= now;
      if (free === 8) this.bytes[i] = 0;
      this.bytes[i] |= ((n >>> left) & ((1 << now) - 1)) << (free - now);
      this.at += now;
    }
  }

  /** What has been written, until the next `restart`. The bits left of the last byte are 0. */
  written(): Uint8Array {
    return this.bytes.subarray(0, Math.ceil(this.at / 8));
  }
}

export class BitReader {
  private readonly bytes: Uint8Array;
  private at = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  take(bits: number): number {
    if (this.at + bits > this.bytes.length * 8) throw new RangeError('there is nothing left to read');
    let n = 0;
    for (let left = bits; left > 0;) {
      const free = 8 - (this.at & 7),
        now = Math.min(free, left);
      // Not with <<, which turns 32 bits into a negative number.
      n = n * 2 ** now + ((this.bytes[this.at >> 3] >> (free - now)) & ((1 << now) - 1));
      left -= now;
      this.at += now;
    }
    return n;
  }
}
