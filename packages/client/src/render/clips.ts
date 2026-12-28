import type { Sprite, Texture } from 'pixi.js';
import { TICK_RATE } from '@ce/shared';
import type { Assets, ClipArt, ClipName, SpriteName } from '../art/atlas.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import type { Figure } from './figure.ts';

/** A still image that code moves, until somebody draws it. */
export interface Still {
  sprite: SpriteName;
  motion: Motion;
  tint?: number;
}

/** Drawn frame by frame, in art/drawings/. */
export interface Drawn {
  clip: ClipName;
  /**
   * What says which frame it is. `time`: a loop goes on by itself, and the rest starts with the state. The other two
   * follow the simulation, so that the frame of the blow is seen when the blow lands and not when the clip gets there.
   */
  pace: 'time' | 'toBlow' | 'fromBlow';
  /** Instead of it, while it stays in the same place. */
  resting?: ClipName;
  /** Seen from the front and from behind. Without them it looks the same from everywhere. */
  front?: ClipName;
  back?: ClipName;
}

/** Which side of a body is seen. The left is the right turned over. */
export type View = 'side' | 'front' | 'back';

/** What a body looks like while it does one thing. */
export type Clip = Still | Drawn;
export const isDrawn = (clip: Clip): clip is Drawn => 'clip' in clip;

export const play = (clip: ClipName, resting?: ClipName): Drawn => ({ clip, pace: 'time', resting });
/** Drawn from the three sides: `walk`, `walkFront` and `walkBack`. */
type Seen = {
  [N in ClipName]: `${N}Front` extends ClipName ? (`${N}Back` extends ClipName ? N : never) : never;
}[ClipName];
export const seen = (clip: Seen): Drawn => ({ clip, pace: 'time', front: `${clip}Front`, back: `${clip}Back` });
/** For the state that warns, which must say in shared how many `ticks` it lasts: it ends in the frame of the blow. */
export const toBlow = (clip: ClipName): Drawn => ({ clip, pace: 'toBlow' });
/** For the state that starts when the blow lands: it starts in the frame of the blow. */
export const fromBlow = (clip: ClipName): Drawn => ({ clip, pace: 'fromBlow' });

/**
 * How the body of a player does something once. Until it is drawn, code moves whatever the body looks like at that
 * moment, for that many ticks; a clip lasts what it lasts.
 */
export type Gesture = Drawn | { motion: Motion; ticks: number };

/** Which of its clips is seen of a body that is like that. */
export function clipOf({ clip, resting, front, back }: Drawn, { moving, view }: Stance): ClipName {
  if (resting !== undefined && !moving) return resting;
  return (view === 'front' ? front : view === 'back' ? back : undefined) ?? clip;
}

/** What an icon or something that flies off shows of it. */
export const pictureOf = (clip: Clip): SpriteName | ClipName => (isDrawn(clip) ? clip.clip : clip.sprite);

/** What is seen over any clip while a blow lands on that body. */
export interface Overlay {
  tint: number;
  /** Plays whole on top of the body. */
  clip?: ClipName;
}

/** What a body is doing at the moment that is drawn. Whoever draws it fills in what it knows. */
export interface Stance {
  /** Seconds since the page opened, for what repeats without end. */
  time: number;
  /** Tells one body from another, so that they do not all move at once. */
  id: number;
  flip: 1 | -1;
  view: View;
  moving: boolean;
  /** Pixels from its centre down to its feet. */
  feet: number;
  /** Pixels over the ground. Its shadow stays there. */
  lift: number;
  /** Ticks it has been doing it, and those left until it ends or 0 if nobody knows. With decimals. */
  age: number;
  left: number;
  /**
   * From 0 to 1: how far a plant is through its stage, a gesture through its time, or whoever fell through getting up.
   * Of the beast, the steps it has taken, with decimals.
   */
  progress: number;
  /** Of a player: the colour of their clothes and the shape on their hat. */
  color: number;
  mark: Texture | null;
}

export const createStance = (): Stance => ({
  time: 0,
  id: 0,
  flip: 1,
  view: 'side',
  moving: false,
  feet: 0,
  lift: 0,
  age: 0,
  left: 0,
  progress: 0,
  color: 0xffffff,
  mark: null,
});

/** Ticks between two bodies that follow each other, so that their loops do not go in step. */
const APART = 5;

/** How far it is into its clip, in ticks. */
export function ticksInto({ pace }: Drawn, { timeline }: ClipArt, { time, id, age, left }: Stance): number {
  if (pace === 'toBlow') return timeline.blow - left;
  if (pace === 'fromBlow') return timeline.blow + age;
  return timeline.loop ? time * TICK_RATE + id * APART : age;
}

/** Draws a clip with its feet at a point of the world. It says everything about the body, so nothing stays from before. */
export function pose(assets: Assets, figure: Figure, clip: Clip, x: number, y: number, stance: Stance): void {
  if (isDrawn(clip)) {
    const art = assets.clip(clipOf(clip, stance));
    figure.draw(art, frameAt(art.timeline, ticksInto(clip, art, stance)), x, y, stance);
    return;
  }
  figure.still(assets.sprite(clip.sprite), x, y, stance, clip.tint ?? 0xffffff);
  clip.motion(figure.body, stance);
}

/** Draws a clip that plays once and then is not seen any more. False when it is over. */
export function playOnce(figure: Figure, art: ClipArt, ticks: number, x: number, y: number, stance: Stance): boolean {
  if (ticks >= lengthOf(art.timeline)) {
    figure.hide();
    return false;
  }
  figure.draw(art, frameAt(art.timeline, ticks), x, y, stance);
  return true;
}

export type Motion = (body: Sprite, stance: Stance) => void;

export const still: Motion = () => {};

export const hop: Motion = (body, { time, id, flip }) => {
  const up = Math.sin(time * 11 + id);
  body.scale.set(flip * (1 - up * 0.05), 1 + up * 0.06);
  body.rotation = up * 0.05;
};
/** It crouches and shakes: a blow is coming. */
export const brace: Motion = (body, { time, id, flip }) => {
  body.x += Math.sin(time * 60) * 1.3;
  body.scale.set(flip * 1.12, 0.88);
  body.rotation = Math.sin(time * 11 + id) * 0.05;
};
export const lunge: Motion = (body, stance) => {
  hop(body, stance);
  body.rotation = stance.flip * 0.4;
};

export const waddle: Motion = (body, { time }) => {
  const side = Math.sin(time * 15);
  body.y -= Math.abs(side) * 2;
  body.rotation = side * 0.09;
};
export const dash: Motion = (body, stance) => {
  if (stance.moving) waddle(body, stance);
  body.scale.set(stance.flip * 1.25, 0.8);
};
export const lie: Motion = (body) => {
  body.rotation = Math.PI / 2;
};

// PROVISIONAL, like all that moves a still image: enough to see who does what and when, until each one is drawn.

/** From 0 up to 1 and back. */
const once = (progress: number): number => Math.sin(progress * Math.PI);
export const swing: Motion = (body, { flip, progress }) => {
  body.rotation = flip * 0.5 * once(progress);
  body.y -= 2 * once(progress);
};
export const pull: Motion = (body, { progress }) => {
  body.scale.y *= 1 + 0.25 * once(progress);
};
export const jump: Motion = (body, { time, id }) => {
  body.y -= Math.abs(Math.sin(time * 7 + id)) * 5;
};

export const sway: Motion = (body, { time, id }) => {
  body.rotation = Math.sin(time * 1.8 + id) * 0.04;
};
export const swell: Motion = (body, stance) => {
  sway(body, stance);
  body.scale.y = 1 + Math.sin(stance.time * 4 + stance.id) * 0.06;
};
/** It wants to wake up, more and more. */
export const struggle: Motion = (body, stance) => {
  const { time, id, progress } = stance;
  swell(body, stance);
  body.x += Math.sin(time * 45 + id) * (1 + progress * 1.5);
  body.rotation = Math.sin(time * 30 + id) * 0.16;
  if (Math.sin(time * 16) > 0) body.tint = 0xff7d6b;
};
export const bounce: Motion = (body, { time, id }) => {
  body.y -= Math.abs(Math.sin(time * 4 + id)) * 4;
  body.scale.set(0.8);
};
/** About to disappear: it comes and goes. */
export const blink: Motion = (body, stance) => {
  bounce(body, stance);
  body.visible = Math.sin(stance.time * 20) >= 0;
};

// PROVISIONAL: the head of the beast.
/** In time with its steps: `progress` is how far it has walked, in half turns of its legs. */
export const nod: Motion = (body, { progress }) => {
  const walked = progress * Math.PI;
  body.x += Math.sin(walked * 2) * 3;
  body.y += Math.sin(walked) * 4;
};
export const plead: Motion = (body, stance) => {
  nod(body, stance);
  body.rotation = Math.sin(stance.time * 2) * 0.05;
};
export const bow: Motion = (body, { time }) => {
  body.x -= 6;
  body.rotation = 0.12 + Math.sin(time * 1.5) * 0.03;
};
export const arrive: Motion = (body, { time }) => {
  body.rotation = Math.sin(time * 2.5) * 0.08 - 0.06;
};
export const die: Motion = (body, { age }) => {
  const down = Math.min(1, age / 30);
  body.x -= 14 * down;
  body.rotation = 0.3 * down;
};
export const gulp: Motion = (body, { progress }) => {
  body.x += 8 * once(progress);
};
export const shudder: Motion = (body, { progress }) => {
  body.x += Math.sin(progress * 40) * 5 * (1 - progress);
};
/** With little life left. */
export const limp: Motion = (body, { time }) => {
  const size = 1 + Math.max(0, Math.sin(time * 7)) ** 6 * 0.05;
  body.scale.set(size, 2 - size);
};

export const beat: Motion = (body, { time }) => {
  const size = heartbeat(time);
  body.scale.set(size, 2 - size);
};
export const heartbeat = (time: number): number => 1 + Math.max(0, Math.sin(time * 4)) ** 6 * 0.09;

/** Thrown up in the air, it lands `flight` ticks later. */
export const lob =
  (flight: number): Motion =>
  (body, { time, left }) => {
    body.y -= Math.sin((Math.min(flight, left) / flight) * Math.PI) * 26;
    body.rotation = time * 9;
  };
