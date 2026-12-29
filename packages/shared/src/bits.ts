/** Numbers one after another, each one with only the bits it needs. The other end reads them in the same order. */
export class BitWriter {
  private readonly bytes: Uint8Array;
  private used = 0;
  /** Its last `waiting` bits do not fill a byte yet. */
  private held = 0;
  private waiting = 0;
  /** Numbers that did not fit, since the start of everything. */
  clipped = 0;

  constructor(size: number) {
    this.bytes = new Uint8Array(size);
  }

  /** Back to the start, to write over what there was. */
  restart(): void {
    this.used = 0;
    this.waiting = 0;
  }

  /**
   * A whole number of up to 16 bits. One that does not fit stays at the nearest that does and spoils no other, so a game
   * goes on; it is counted, for the tests to notice.
   */
  put(value: number, bits: number): void {
    const n = Math.max(0, Math.min((1 << bits) - 1, value)) | 0;
    if (n !== value) this.clipped++;
    this.held = (this.held << bits) | n;
    this.waiting += bits;
    while (this.waiting >= 8) {
      this.waiting -= 8;
      this.bytes[this.used++] = this.held >> this.waiting;
    }
  }

  /** What has been written, until the next `restart`. The bits left of the last byte are 0. */
  written(): Uint8Array {
    if (this.waiting > 0) this.put(0, 8 - this.waiting);
    return this.bytes.subarray(0, this.used);
  }
}

export class BitReader {
  private readonly bytes: Uint8Array;
  private used = 0;
  /** Its last `left` bits have not been taken yet. */
  private held = 0;
  private left = 0;

  constructor(bytes: Uint8Array) {
    this.bytes = bytes;
  }

  /** Up to 16. */
  take(bits: number): number {
    while (this.left < bits) {
      if (this.used >= this.bytes.length) throw new RangeError('there is nothing left to read');
      this.held = (this.held << 8) | this.bytes[this.used++];
      this.left += 8;
    }
    this.left -= bits;
    return (this.held >> this.left) & ((1 << bits) - 1);
  }
}
