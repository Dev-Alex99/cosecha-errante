import type { Phase } from '@ce/shared';
import { play, stride, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import type { Cue } from '../sound/audio.ts';
import type { Act } from './card.ts';

export const heart: { clips: Readonly<Record<'beat' | 'weak', Clip>>; light: Light } = {
  clips: { beat: play('heart.beat'), weak: play('heart.weak') },
  light: { radius: 150, color: 0xffb090, night: 1, halo: 0, up: 8 },
};

/** Its eye, at night. */
export const BEAST_EYE: Light = { radius: 40, color: 0xffe0a0, night: 0.9, halo: 0, up: 0 };

/** What the beast goes on doing. `hungry` still walks, and `stop` is what it does when there is nothing left to eat. */
export type Mood = 'rest' | 'walk' | 'trot' | 'hungry' | 'stop' | 'arrive' | 'die';

/** What it does once, over its mood. */
export type Reaction = 'eat' | 'pain' | 'go';

/** What its head shows, and the sound each mood starts with. */
export const BEAST_CLIPS: Readonly<Record<Mood, Clip>> = {
  rest: play('beast.rest'),
  walk: stride('beast.walk'),
  trot: stride('beast.trot'),
  hungry: play('beast.hungry'),
  stop: play('beast.stop'),
  arrive: play('beast.arrive'),
  die: play('beast.die'),
};
export const BEAST_SOUNDS: Readonly<Record<Mood, Cue>> = {
  rest: 'silent',
  // Its steps are what sounds.
  walk: 'silent',
  trot: 'beastSnort',
  hungry: 'beastRumble',
  stop: 'beastHungry',
  // The end of the journey sounds at the same time.
  arrive: 'silent',
  die: 'silent',
};
export const BEAST_GESTURES: Readonly<Record<Reaction, Clip>> = {
  eat: play('beast.eat'),
  pain: play('beast.pain'),
  go: play('beast.go'),
};

/** Each time that two of its feet touch the ground. Its legs and its head already show it. */
export const STEP: Act = { show: null, clip: null, sound: 'beastStep' };

/** What no event tells. Eating is in that of feeding it, and most of its pain in that of the blow to the heart. */
export const beast = {
  go: { show: null, clip: null, sound: 'beastSnort', beast: 'go' },
  pain: { show: null, clip: null, sound: 'beastPain', beast: 'pain' },
} as const satisfies Record<string, Act>;

/** How the journey ends. */
export const JOURNEY_SOUNDS: Readonly<Record<keyof typeof Phase, Cue>> = {
  Lobby: 'silent',
  Playing: 'silent',
  Won: 'victory',
  Lost: 'defeat',
};
