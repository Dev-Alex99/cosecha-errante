import type { Phase } from '@ce/shared';
import { arrive, beat, bow, die, gulp, limp, nod, plead, shudder, type Clip, type Gesture } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import type { Cue } from '../sound/audio.ts';
import type { Act } from './card.ts';

export const heart: { clips: Readonly<Record<'beat' | 'weak', Clip>>; light: Light } = {
  clips: { beat: { sprite: 'heart', motion: beat }, weak: { sprite: 'heart', motion: limp } },
  light: { radius: 150, color: 0xffb090, night: 1, halo: 0, up: 8 },
};

/** What the beast goes on doing. `hungry` still walks, and `stop` is what it does when there is nothing left to eat. */
export type Mood = 'rest' | 'walk' | 'trot' | 'hungry' | 'stop' | 'arrive' | 'die';

/** What it does once, over its mood. */
export type Reaction = 'eat' | 'pain' | 'go';

/** What its head shows, and the sound each mood starts with. */
export const BEAST_CLIPS: Readonly<Record<Mood, Clip>> = {
  rest: { sprite: 'head', motion: nod },
  walk: { sprite: 'head', motion: nod },
  trot: { sprite: 'head', motion: nod },
  hungry: { sprite: 'head', motion: plead },
  stop: { sprite: 'head', motion: bow },
  arrive: { sprite: 'head', motion: arrive },
  die: { sprite: 'head', motion: die },
};
export const BEAST_SOUNDS: Readonly<Record<Mood, Cue>> = {
  rest: 'silent',
  // Its steps are what sounds.
  walk: 'silent',
  trot: 'missing',
  hungry: 'missing',
  stop: 'beastHungry',
  arrive: 'missing',
  die: 'missing',
};
export const BEAST_GESTURES: Readonly<Record<Reaction, Gesture>> = {
  eat: { motion: gulp, ticks: 16 },
  pain: { motion: shudder, ticks: 14 },
  go: { motion: gulp, ticks: 20 },
};

/** Each time that two of its feet touch the ground. */
export const STEP: Act = { show: null, sound: 'beastStep' };

/** What no event tells. Eating is in that of feeding it, and most of its pain in that of the blow to the heart. */
export const beast = {
  go: { show: null, clip: null, sound: 'missing', beast: 'go' },
  pain: { show: null, clip: null, sound: 'missing', beast: 'pain' },
} as const satisfies Record<string, Act>;

/** How the journey ends. */
export const JOURNEY_SOUNDS: Readonly<Record<keyof typeof Phase, Cue>> = {
  Lobby: 'silent',
  Playing: 'silent',
  Won: 'victory',
  Lost: 'defeat',
};
