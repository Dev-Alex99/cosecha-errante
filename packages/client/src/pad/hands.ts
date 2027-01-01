import { Btn } from '@ce/shared';
import type { Intent } from '../input.ts';
import { Pad, type Pads } from './pads.ts';

/** Of the way of a stick: under the first it is at rest, and from the second on it is all the way there. */
const WALKS = { from: 0.2, to: 0.95 } as const;
/** Larger, because what is aimed is what is pushed back by letting go of it. */
const AIMS = { from: 0.3, to: 0.95 } as const;
/** In units of the world, where the stick just out of its rest and all the way there aim. The bomb falls no farther. */
const NEAR = 24,
  FAR = 170;
/**
 * Units that the aim comes closer in a second. A stick that is let go of goes back in less than a tenth, and what it aimed
 * at stays there. It goes away at once.
 */
const COMES = 260;

/** How much of its way from `from` to `to`, up to 1. At rest it is not above 0. */
const reachOf = (length: number, { from, to }: typeof WALKS | typeof AIMS): number =>
  Math.min(1, (length - from) / (to - from));

/** What each button does while there is a game. Those of the crops are not here: they only change what is in the hand. */
const DOES: Readonly<Partial<Record<number, number>>> = {
  [Pad.RightTrigger]: Btn.Fire,
  [Pad.LeftTrigger]: Btn.Use,
  [Pad.South]: Btn.Interact,
  // With the thumb still on the stick that aims, and where many look for it.
  [Pad.LeftBumper]: Btn.Dash,
  [Pad.East]: Btn.Dash,
};
/** These go on for as long as they are down, as with their keys. */
const HELD = [Pad.RightTrigger, Pad.LeftTrigger, Pad.South] as const;

/** Turns the gamepad in the hands into what the player wants. A touch shorter than a tick is kept, so that none is lost. */
export class Hands {
  private readonly pads: Pick<Pads, 'sticks' | 'isDown'>;
  private tapped = 0;
  /** Of `HELD`, those that went down for the game. The rest were for a menu, and do nothing until they go down again. */
  private held = 0;
  /** Where it aims, as a direction and how far. */
  private x = 0;
  private y = 0;
  private far = FAR;
  /** Somebody has aimed: until then it is where they walk. */
  private hasAimed = false;

  constructor(pads: Pick<Pads, 'sticks' | 'isDown'>) {
    this.pads = pads;
  }

  /** A button that goes down with the game listening, and that nothing over it has taken. Whether it does something. */
  press(button: number): boolean {
    const does = DOES[button];
    if (does === undefined) return false;
    this.tapped |= does;
    if (does !== Btn.Dash) this.held |= does;
    return true;
  }
  /** What is down, or has just been, was for something that is no longer there. */
  release(): void {
    this.tapped = this.held = 0;
  }

  /** Somebody takes it who was playing with something else: it aims where they look until they say otherwise. */
  forget(): void {
    this.x = this.y = 0;
    this.far = FAR;
    this.hasAimed = false;
  }
  /** Where the player looks, which is where they shoot before anybody has touched a stick. */
  face(angle: number): void {
    if (this.aims) return;
    this.x = Math.cos(angle);
    this.y = Math.sin(angle);
  }

  /** It knows where to. */
  get aims(): boolean {
    return this.x !== 0 || this.y !== 0;
  }

  /** Once in each frame. */
  step(dt: number): void {
    const { lx, ly, rx, ry } = this.pads.sticks;
    for (const button of HELD) if (!this.pads.isDown(button)) this.held &= ~DOES[button]!;
    const length = Math.hypot(rx, ry),
      reach = reachOf(length, AIMS);
    if (reach > 0) {
      this.hasAimed = true;
      this.x = rx / length;
      this.y = ry / length;
      this.far = Math.max(NEAR + (FAR - NEAR) * reach, this.far - COMES * dt);
    }
    const walks = Math.hypot(lx, ly);
    if (this.hasAimed || walks <= WALKS.from) return;
    this.x = lx / walks;
    this.y = ly / walks;
  }

  /** Where that is from `from`, into `to`. */
  reach(from: { readonly x: number; readonly y: number }, to: { x: number; y: number }): void {
    to.x = from.x + this.x * this.far;
    to.y = from.y + this.y * this.far;
  }

  /** Adds to `intent`, once in each tick, what the gamepad asks for. `at`: where the player is. Every touch comes out once. */
  add(intent: Intent, at: { readonly x: number; readonly y: number }, aims: boolean): void {
    const { lx, ly } = this.pads.sticks;
    const length = Math.hypot(lx, ly),
      reach = reachOf(length, WALKS);
    // The keys are all or nothing: whoever presses one has left the stick.
    if (reach > 0 && intent.mx === 0 && intent.my === 0) {
      intent.mx = Math.round((lx / length) * reach * 127);
      intent.my = Math.round((ly / length) * reach * 127);
    }
    intent.buttons |= this.tapped | this.held;
    this.tapped = 0;
    if (!aims || !this.aims) return;
    intent.ax = Math.round(at.x + this.x * this.far);
    intent.ay = Math.round(at.y + this.y * this.far);
  }
}
