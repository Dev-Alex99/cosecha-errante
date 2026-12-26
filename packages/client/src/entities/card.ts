import { Stage, type Did, type PlotView } from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import type { Clip, Overlay } from '../render/clips.ts';
import type { Fx } from '../render/fx.ts';
import type { Light } from '../render/lights.ts';
import type { Cue } from '../sound/audio.ts';

// The card of each entity says how it looks, what light it gives and how it sounds. A missing part does not compile.
// What is not seen, lit or heard is said too: `null` for the first two, and for a sound `silent` or `missing`.

/** What is seen of something that happens at a point. `a` is the data of its event. */
export type Show = (fx: Fx, x: number, y: number, a: number) => void;

/** Something that happens once. */
export interface Act {
  show: Show | null;
  /**
   * Plays whole at that point, even if whoever did it is gone. Null if something else already shows it or there is
   * nothing to see. Without it, the drawing is still to be done: `pnpm arte faltan` lists it.
   */
  clip?: ClipName | null;
  /** The same always, or one for each `a`. */
  sound: Cue | ((a: number) => Cue);
}
export const soundOf = ({ sound }: Act, a: number): Cue => (typeof sound === 'function' ? sound(a) : sound);

export interface EventCard extends Act {
  /**
   * Whether it is the answer to what a player does, shown as soon as it arrives. The rest waits until the enemies, which
   * are drawn about 100 ms late, get to that moment.
   */
  atOnce: boolean;
}

/** One entry for each state its file in shared declares. */
export interface EnemyCard<State extends PropertyKey = string> {
  clips: Readonly<Record<State, Clip>>;
  hurt: Overlay;
  death: EventCard;
  /** Radius of the circle that shows where the blow of a state will land. */
  rings: Readonly<Partial<Record<State, number>>> | null;
  /** The states in which it goes for the heart because nobody is near: it stands out until someone attends it. */
  alarms: Readonly<Partial<Record<State, true>>> | null;
  light: Light | null;
  /** Each one plays once, when its state starts, and ends with whoever makes it. */
  sounds: Readonly<Record<State, Cue>>;
  /**
   * The states that warn of a blow against the nearest player, and how close they have to be for it to be against them
   * and not against the beast. Whoever it is for hears it over the rest.
   */
  threatens: Readonly<Partial<Record<State, number>>>;
}

export type Growth = 'dry' | 'sprout' | 'tall' | 'ripe' | 'restless';

const GROWTH: Readonly<Record<(typeof Stage)[keyof typeof Stage], Growth | null>> = {
  [Stage.Empty]: null,
  [Stage.Dry]: 'dry',
  [Stage.Growing]: 'sprout',
  [Stage.Ripe]: 'ripe',
  [Stage.Restless]: 'restless',
};
const TALL_FROM = 0.45;

/** Null when nothing grows there. */
export function growthOf({ stage, progress }: PlotView): Growth | null {
  const growth = GROWTH[stage as keyof typeof GROWTH];
  return growth === 'sprout' && progress > TALL_FROM ? 'tall' : growth;
}

export interface CropCard {
  clips: Readonly<Record<Growth, Clip>>;
  /** Harvested: on the ground, in the store and on its way to the mouth. */
  pickup: Clip;
  lights: Readonly<Record<Growth, Light | null>>;
  /** Each one plays once, when its stage starts. */
  sounds: Readonly<Record<Growth | 'awaken', Cue>>;
  /** The player uses it as a weapon, without waiting for the server. */
  use: Act;
}

export interface ShotCard {
  clip: Clip;
  light: Light | null;
  /** When it leaves. */
  sound: Cue;
}

export type Bearing = 'rest' | 'walk' | 'dash' | 'down';

export interface PlayerCard {
  color: number;
  clips: Readonly<Record<Bearing, Clip>>;
  light: Light;
  /** Each one plays once, when they start doing it. */
  sounds: Readonly<Record<Bearing, Cue>>;
}

/** What a player does by themselves, without waiting for the server. What `Use` does is in the card of each crop. */
export type PlayerActs = Readonly<Record<Exclude<keyof typeof Did, 'Use'>, Act>>;
