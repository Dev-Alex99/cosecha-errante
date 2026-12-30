/** Further than this it is not dissolved: it jumps. */
const FAR = 48;

/** What the prediction of where this player is was wrong by, which goes away little by little instead of all at once. */
export class Slip {
  x = 0;
  y = 0;

  /** `unseen`: nobody looks, so there is nothing to hide. */
  push(dx: number, dy: number, unseen: boolean): void {
    this.x += dx;
    this.y += dy;
    if (unseen || Math.hypot(this.x, this.y) > FAR) this.x = this.y = 0;
  }

  fade(dt: number): void {
    const left = Math.exp(-dt * 12);
    this.x *= left;
    this.y *= left;
  }
}
