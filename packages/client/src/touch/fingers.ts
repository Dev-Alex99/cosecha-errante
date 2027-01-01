import { Btn } from '@ce/shared';
import type { Intent } from '../input.ts';

interface Place {
  readonly x: number;
  readonly y: number;
}

/** What can be under a finger when it lands. */
const ZONES = ['walk', 'fire', 'use', 'interact', 'dash'] as const;
export type Zone = (typeof ZONES)[number];
/** Those with which somebody also aims. */
export type Weapon = 'fire' | 'use';

/** What the fingers need to know of the game. */
export interface Field {
  /** The nearest enemy that it reaches from there, or null. It is the only help that there is to aim. */
  nearest: (weapon: Weapon, from: Place) => Place | null;
  /** What is in the hand falls where it is aimed, and stays thrown: it goes out when the finger leaves, and not before. */
  lands: () => boolean;
  /** Somebody has touched the button of the crop with nobody to throw it at: it is kept, and they have to see why. */
  refuse: () => void;
}

/** In CSS pixels from where the finger landed: under the first it has not moved, and from the second on it is all the way. */
const WALKS = { from: 8, to: 44 } as const;
const AIMS = { from: 12, to: 72 } as const;
/** In units of the world, what a finger that has just begun to aim and one that is all the way there reach. */
const NEAR = 24,
  FAR = 170;

/** A direction, and how far. */
interface Aim {
  x: number;
  y: number;
  far: number;
}

interface Finger {
  readonly id: number;
  readonly zone: Zone;
  /** Where it landed. That of whoever walks comes after the finger, so that turning back is always as short. */
  fromX: number;
  fromY: number;
  x: number;
  y: number;
  /** It has gone far enough to aim by itself. Coming back does not undo it: with what is thrown, it is how to regret it. */
  drags: boolean;
  /** Null until it is known. Two of them can aim at once: each one goes where it was told. */
  aim: Readonly<Aim> | null;
  /** Some tick has already heard of it. */
  heard: boolean;
}

const WEAPONS = { fire: Btn.Fire, use: Btn.Use } as const;
const reachOf = (length: number, { from, to }: typeof WALKS | typeof AIMS): number =>
  Math.max(0, Math.min(1, (length - from) / (to - from)));

/**
 * Turns the fingers on the screen into what the player wants. Each one does a single thing from where it lands until it
 * leaves, wherever it goes meanwhile. A touch shorter than a tick is kept, so that none is lost.
 */
export class Fingers {
  /** One in each place. Without lists: it is looked at in each frame. */
  private readonly on: Record<Zone, Finger | null> = { walk: null, fire: null, use: null, interact: null, dash: null };
  /** What has left and no tick has heard of yet. */
  private left: Finger[] = [];
  private tapped = 0;
  /** What the last tick heard of those. */
  private pressed = 0;
  /** That of the last one. It starts looking to the right, as the drawings do. */
  private readonly aim: Aim = { x: 1, y: 0, far: FAR };
  /** Somebody has aimed: until then it is where they walk, as with a gamepad. */
  private hasAimed = false;
  private readonly field: Field;

  constructor(field: Field) {
    this.field = field;
  }

  /** Where the player looks, for whoever starts to play with them. */
  face(angle: number): void {
    Object.assign(this.aim, { x: Math.cos(angle), y: Math.sin(angle), far: FAR });
    this.hasAimed = false;
  }

  /** False if there is already a finger there: one hand that rests on the other does nothing. */
  down(id: number, zone: Zone, x: number, y: number): boolean {
    if (this.on[zone]) return false;
    this.on[zone] = { id, zone, fromX: x, fromY: y, x, y, drags: false, aim: null, heard: false };
    if (zone === 'dash') this.tapped |= Btn.Dash;
    if (zone === 'interact') this.tapped |= Btn.Interact;
    return true;
  }

  move(id: number, x: number, y: number): void {
    const finger = this.find(id);
    if (!finger) return;
    finger.x = x;
    finger.y = y;
    const dx = x - finger.fromX,
      dy = y - finger.fromY,
      length = Math.hypot(dx, dy);
    if (finger.zone === 'walk') {
      const over = length - WALKS.to;
      if (over <= 0) return;
      finger.fromX += (dx / length) * over;
      finger.fromY += (dy / length) * over;
    } else if (isWeapon(finger.zone) && length > AIMS.from) {
      finger.drags = true;
      finger.aim = { x: dx / length, y: dy / length, far: NEAR + (FAR - NEAR) * reachOf(length, AIMS) };
      Object.assign(this.aim, finger.aim);
      this.hasAimed = true;
    }
  }

  up(id: number): void {
    const finger = this.find(id);
    this.cancel(id);
    if (finger && isWeapon(finger.zone)) this.left.push(finger);
  }
  /** The browser has taken it for itself. Nobody has decided to let go of anything. */
  cancel(id: number): void {
    const finger = this.find(id);
    if (finger) this.on[finger.zone] = null;
  }
  /** What the fingers were doing was for something that is no longer there: they do nothing until they land again. */
  release(): void {
    for (const zone of ZONES) this.on[zone] = null;
    this.left = [];
    this.tapped = this.pressed = 0;
  }

  private find(id: number): Finger | null {
    for (const zone of ZONES) if (this.on[zone]?.id === id) return this.on[zone];
    return null;
  }
  has(zone: Zone): boolean {
    return this.on[zone] !== null;
  }

  /** Where whoever walks landed and where they are now, for who draws it. Null: nobody does. */
  get walker(): { readonly fromX: number; readonly fromY: number; readonly x: number; readonly y: number } | null {
    return this.on.walk;
  }
  /** Somebody is aiming with the finger, and what they aim at has to be seen. */
  get aims(): boolean {
    return isOut(this.on.fire) || isOut(this.on.use);
  }
  /** Where that is from `from`, into `to`. */
  reach(from: Place, to: { x: number; y: number }): void {
    to.x = from.x + this.aim.x * this.aim.far;
    to.y = from.y + this.aim.y * this.aim.far;
  }

  /** Adds to `intent`, once in each tick, what the fingers ask for. `at`: where the player is. */
  add(intent: Intent, at: Place): void {
    this.walk(intent);
    intent.buttons |= this.press();
    let asks = 0;
    if (this.on.fire) asks |= this.does(this.on.fire, 'fire', at);
    asks |= this.hold(at);
    for (const finger of this.left) asks |= this.leave(finger, at);
    if (this.left.length > 0) this.left = [];
    intent.buttons |= asks;
    // Also with no weapon under a finger: nobody moves the mouse, which would go on pointing at a corner.
    intent.ax = Math.round(at.x + this.aim.x * this.aim.far);
    intent.ay = Math.round(at.y + this.aim.y * this.aim.far);
  }

  /**
   * Dodging, and doing something, which goes on while the finger is there. Two touches are two: if no tick has seen the
   * finger up between them, this one does, and the second waits for the next. Food is thrown once for each.
   */
  private press(): number {
    const again = this.tapped & this.pressed & Btn.Interact;
    this.pressed = (this.tapped | (this.on.interact ? Btn.Interact : 0)) & ~again;
    this.tapped = again;
    return this.pressed;
  }

  private walk(intent: Intent): void {
    const finger = this.on.walk;
    if (!finger) return;
    const dx = finger.x - finger.fromX,
      dy = finger.y - finger.fromY,
      length = Math.hypot(dx, dy),
      reach = reachOf(length, WALKS);
    // The keys are all or nothing: whoever presses one has left the screen.
    if (reach === 0 || intent.mx !== 0 || intent.my !== 0) return;
    intent.mx = Math.round((dx / length) * reach * 127);
    intent.my = Math.round((dy / length) * reach * 127);
    if (this.hasAimed) return;
    this.aim.x = dx / length;
    this.aim.y = dy / length;
  }

  /** A crop is spent: it waits to know whether this is a touch or somebody who aims. */
  private hold(at: Place): number {
    const { use } = this.on;
    return use && isOut(use) && !this.field.lands() ? this.does(use, 'use', at) : 0;
  }

  /** What one that has just left still had to do. */
  private leave(finger: Finger, at: Place): number {
    if (finger.heard || (finger.drags && finger.zone === 'use' && !isOut(finger))) return 0;
    return this.does(finger, finger.zone as Weapon, at);
  }

  /**
   * Whoever has not dragged goes for the nearest enemy, which is asked for only once: a finger that stays there does not
   * go on aiming by itself. With nobody there the sling goes where it did, and the crop, which is spent, stays.
   */
  private does(finger: Finger, weapon: Weapon, at: Place): number {
    finger.heard = true;
    if (!finger.aim) {
      const to = this.field.nearest(weapon, at);
      if (!to && weapon === 'use') {
        this.field.refuse();
        return 0;
      }
      finger.aim = (to && this.towards(to, at)) ?? { ...this.aim };
      this.hasAimed ||= to !== null;
    }
    Object.assign(this.aim, finger.aim);
    return WEAPONS[weapon];
  }
  private towards(to: Place, at: Place): Aim | null {
    const dx = to.x - at.x,
      dy = to.y - at.y,
      far = Math.hypot(dx, dy);
    return far === 0 ? null : { x: dx / far, y: dy / far, far };
  }
}

const isWeapon = (zone: Zone): zone is Weapon => zone === 'fire' || zone === 'use';
/** It is out of where it landed: back there, somebody who was aiming has regretted it. */
const isOut = (one: Finger | null): boolean =>
  one !== null && one.drags && Math.hypot(one.x - one.fromX, one.y - one.fromY) > AIMS.from;
