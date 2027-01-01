/** The buttons by where they are, as the browsers number them when they know the gamepad. */
export const Pad = {
  South: 0,
  East: 1,
  West: 2,
  North: 3,
  LeftBumper: 4,
  RightBumper: 5,
  LeftTrigger: 6,
  RightTrigger: 7,
  Select: 8,
  Start: 9,
  Up: 12,
  Down: 13,
  Left: 14,
  Right: 15,
} as const;
export type PadButton = (typeof Pad)[keyof typeof Pad];
const COUNT = 17;

/** How far a trigger goes in to be down, and how far it comes back to be up: one held halfway does not flicker. */
const DOWN = 0.4,
  UP = 0.25;
/** A stick that goes past this is somebody's hand. One that is worn out rests well inside. */
const MOVED = 0.5;

/** One of those connected, as it was the last time. */
class Held {
  readonly down = new Uint8Array(COUNT);
  isMoved = false;
  /**
   * Seen for the first time. Browsers say nothing of a gamepad until one of its buttons is pressed: that one says whose
   * hands it is in, and nothing else.
   */
  isNew = true;
}

/** What is told of them. */
export interface PadEvents {
  /** A button goes down. Also whether it goes up before the next look. */
  press: (button: number) => void;
  /** Somebody uses one, with a button or with a stick that was at rest. */
  touch: () => void;
  /** One that the browser does not know how to read has been touched: its buttons could be any. */
  unknown: (id: string) => void;
  /** The one in the hands is gone. */
  lost: () => void;
}

/**
 * The gamepads, looked at once in each frame, because browsers say nothing when a button goes down. The one that counts
 * is the last that somebody has touched. In each look nothing is made: only the browser makes its own list.
 */
export class Pads {
  /** Of the one in the hands, from -1 to 1. */
  readonly sticks = { lx: 0, ly: 0, rx: 0, ry: 0 };
  /** The name that the browser gives to the one in the hands. Empty: none. */
  id = '';
  private active = -1;
  private listens = true;
  private readonly held: (Held | undefined)[] = [];
  private readonly refused = new Set<string>();
  private readonly events: PadEvents;

  constructor(events: PadEvents) {
    this.events = events;
  }

  isDown(button: PadButton): boolean {
    return this.listens && this.held[this.active]?.down[button] === 1;
  }

  /**
   * `listens`: the window has the focus. Chrome goes on reading them for one that is only in sight. Whether there is any.
   */
  look(listens: boolean): boolean {
    let isAny = false;
    this.listens = listens;
    const all = navigator.getGamepads();
    for (let i = 0; i < Math.max(all.length, this.held.length); i++) {
      const pad = all[i];
      if (pad?.connected) {
        isAny = true;
        this.read(pad, i, listens);
      } else this.drop(i);
    }
    if (this.active < 0) return isAny;
    const { sticks } = this,
      axes = all[this.active]!.axes;
    sticks.lx = listens ? axisOf(axes, 0) : 0;
    sticks.ly = listens ? axisOf(axes, 1) : 0;
    sticks.rx = listens ? axisOf(axes, 2) : 0;
    sticks.ry = listens ? axisOf(axes, 3) : 0;
    return isAny;
  }

  private drop(i: number): void {
    this.held[i] = undefined;
    if (i !== this.active) return;
    this.active = -1;
    this.id = '';
    const { sticks } = this;
    sticks.lx = sticks.ly = sticks.rx = sticks.ry = 0;
    this.events.lost();
  }

  private read(pad: Gamepad, i: number, listens: boolean): void {
    const held = (this.held[i] ??= new Held()),
      { buttons, axes } = pad,
      isKnown = pad.mapping === 'standard';
    let isMoved = false;
    for (let a = 0; a < 4; a++) if (Math.abs(axisOf(axes, a)) > MOVED) isMoved = true;
    // Its axes may be triggers, which rest at one end.
    if (isKnown && listens && isMoved && !held.isMoved) this.take(pad, i);
    held.isMoved = isMoved;
    for (let b = 0; b < Math.min(buttons.length, COUNT); b++) {
      const { value, pressed } = buttons[b],
        was = held.down[b] === 1,
        // Some say that it is pressed and give no value.
        is = value === 0 ? pressed : value > (was ? UP : DOWN);
      held.down[b] = Number(is);
      if (!is || was || !listens) continue;
      if (isKnown) {
        this.take(pad, i);
        if (!held.isNew) this.events.press(b);
      } else if (!this.refused.has(pad.id)) {
        this.refused.add(pad.id);
        this.events.unknown(pad.id);
      }
    }
    held.isNew = false;
  }

  private take(pad: Gamepad, i: number): void {
    this.active = i;
    this.id = pad.id;
    this.events.touch();
  }
}

/** Some go a hair past their end. What is farther, or is not a number, is no stick at all. */
const PAST = 1.1;
const axisOf = (axes: readonly number[], i: number): number => {
  const at = axes[i];
  return Math.abs(at) <= PAST ? Math.max(-1, Math.min(1, at)) : 0;
};
