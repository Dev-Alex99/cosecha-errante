import type { Texture } from 'pixi.js';
import { TICK_RATE } from '@ce/shared';
import type { Assets, ClipArt, ClipName } from '../art/atlas.ts';
import { frameAt, lengthOf } from '../art/timeline.ts';
import type { Figure } from './figure.ts';

/** What a body looks like while it does one thing. They are drawn frame by frame, in art/drawings/. */
export interface Clip {
  clip: ClipName;
  /**
   * What says which frame it is. `time`: a loop goes on by itself, and the rest starts with the state. `stride`
   * goes with the steps of the beast, two in each turn of the clip. The other two follow the simulation, so that the
   * frame of the blow is seen when the blow lands and not when the clip gets there.
   */
  pace: 'time' | 'stride' | 'toBlow' | 'fromBlow';
  /** Instead of it, while it stays in the same place. */
  resting?: ClipName;
  /** Seen from the front and from behind. Without them it looks the same from everywhere. */
  front?: ClipName;
  back?: ClipName;
}

/** Which side of a body is seen. The left is the right turned over. */
export type View = 'side' | 'front' | 'back';

export const play = (clip: ClipName, resting?: ClipName): Clip => ({ clip, pace: 'time', resting });
/** Drawn from the three sides: `walk`, `walkFront` and `walkBack`. */
type Seen = {
  [N in ClipName]: `${N}Front` extends ClipName ? (`${N}Back` extends ClipName ? N : never) : never;
}[ClipName];
export const seen = (clip: Seen): Clip => ({ clip, pace: 'time', front: `${clip}Front`, back: `${clip}Back` });
export const stride = (clip: ClipName): Clip => ({ clip, pace: 'stride' });
/** For the state that warns, which must say in shared how many `ticks` it lasts: it ends in the frame of the blow. */
export const toBlow = (clip: ClipName): Clip => ({ clip, pace: 'toBlow' });
/** For the state that starts when the blow lands: it starts in the frame of the blow. */
export const fromBlow = (clip: ClipName): Clip => ({ clip, pace: 'fromBlow' });

/** Which of its clips is seen of a body that is like that. */
export function clipOf({ clip, resting, front, back }: Clip, { moving, view }: Stance): ClipName {
  if (resting !== undefined && !moving) return resting;
  return (view === 'front' ? front : view === 'back' ? back : undefined) ?? clip;
}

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
  /** Steps that the beast has taken, with decimals. */
  steps: number;
  /** Of a player: the colour of their clothes and the shape on their hat. */
  color: number;
  mark: Texture | null;
  /** How much is seen of a line of ink around the colour of their clothes, where the floor is as light as them. */
  outline: number;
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
  steps: 0,
  color: 0xffffff,
  mark: null,
  outline: 0,
});

/** Ticks between two bodies that follow each other, so that their loops do not go in step. */
const APART = 5;

/** How far all those that repeat without end are, in ticks. */
export const loopTicks = (time: number, id: number): number => time * TICK_RATE + id * APART;

/** How far it is into its clip, in ticks. */
export function ticksInto({ pace }: Clip, { timeline }: ClipArt, { time, id, age, left, steps }: Stance): number {
  if (pace === 'toBlow') return timeline.blow - left;
  if (pace === 'fromBlow') return timeline.blow + age;
  if (pace === 'stride') return (steps / 2) * lengthOf(timeline);
  return timeline.loop ? loopTicks(time, id) : age;
}

/** Draws a clip with its feet at a point of the world. It says everything about the body, so nothing stays from before. */
export function pose(assets: Assets, figure: Figure, clip: Clip, x: number, y: number, stance: Stance): void {
  const art = assets.clip(clipOf(clip, stance));
  figure.draw(art, frameAt(art.timeline, ticksInto(clip, art, stance)), x, y, stance);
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

/** Ticks between two beats of the heart: what its clip lasts. */
export const BEAT = 48;
/** The same while the beast hurries. */
export const RACE = 24;
/** How much its light swells. */
export const heartbeat = (time: number, beat = BEAT): number =>
  1 + Math.max(0, Math.sin(((time * TICK_RATE) / beat) * Math.PI * 2)) ** 6 * 0.09;
