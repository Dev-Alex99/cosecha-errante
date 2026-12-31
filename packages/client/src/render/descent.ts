/** Seconds that it takes. A game that has already started waits for nobody. */
const LASTS = 1.4,
  HURRIES = 0.7;
/** For whoever asks for calm it does not move: it gets dark, and when it can be seen again it is already there. */
const FADES = 0.4;

/** The camera between the whole beast, as in the menu, and whoever plays: it goes straight to its place without a cut. */
export class Descent {
  /** How far it still is, from 1 to 0, as a part of what it has to move. */
  far = 0;
  /** How much of the screen is hidden, from 0 to 1. */
  dark = 0;
  private readonly calm: boolean;
  private from = 1;
  private lasts = LASTS;
  private t = LASTS;
  private readonly start = { x: 0, y: 0 };
  /** Where it would be if it were already there. */
  private readonly goal = { x: NaN, y: NaN };

  constructor(calm: boolean) {
    this.calm = calm;
  }

  get goes(): boolean {
    return this.t < this.lasts;
  }

  /** `waited`: whether whoever goes was in the room when the game started. */
  begin(scale: number, { x, y }: { x: number; y: number }, waited: boolean): void {
    this.t = 0;
    this.lasts = this.calm ? FADES : waited ? LASTS : HURRIES;
    this.from = scale;
    Object.assign(this.start, { x, y });
    Object.assign(this.goal, { x: NaN, y: NaN });
  }

  /** The scale to draw with on the way to that one. */
  step(dt: number, to: number): number {
    this.t = Math.min(this.lasts, this.t + dt);
    const { from, t } = this,
      part = t / this.lasts,
      eased = part * part * part * (part * (part * 6 - 15) + 10);
    if (this.calm) {
      this.dark = 1 - Math.abs(2 * part - 1);
      this.far = Number(part < 0.5);
      return part < 0.5 ? from : to;
    }
    if (part === 1) {
      this.far = 0;
      return to;
    }
    const scale = from * (to / from) ** eased;
    // As what is seen shrinks, so that there is a point on the screen that stays where it is.
    this.far = Math.abs(to / from - 1) < 0.01 ? 1 - eased : (1 / scale - 1 / to) / (1 / from - 1 / to);
    return scale;
  }

  /** The middle of the screen: `camera` goes after `x` and `y`, `k` of the way in each frame. */
  move(camera: { x: number; y: number }, x: number, y: number, k: number): void {
    const { far, start, goal } = this;
    if (far === 0 && !Number.isNaN(goal.x)) {
      Object.assign(camera, goal);
      goal.x = NaN;
    }
    const at = far > 0 ? goal : camera;
    if (Number.isNaN(at.x)) Object.assign(at, { x, y });
    at.x += (x - at.x) * k;
    at.y += (y - at.y) * k;
    if (far === 0) return;
    camera.x = goal.x + (start.x - goal.x) * far;
    camera.y = goal.y + (start.y - goal.y) * far;
  }
}
