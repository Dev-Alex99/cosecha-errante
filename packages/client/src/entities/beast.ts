import type { Phase } from '@ce/shared';
import { play, stride, type Clip } from '../render/clips.ts';
import type { Light } from '../render/lights.ts';
import type { Cue } from '../sound/audio.ts';
import type { Act } from './card.ts';

export const heart: { clips: Readonly<Record<'beat' | 'weak' | 'race', Clip>>; light: Light } = {
  clips: { beat: play('heart.beat'), weak: play('heart.weak'), race: play('heart.race') },
  light: { radius: 150, color: 0xffb090, night: 1, halo: 0, up: 8 },
};

/** From the middle of the shell to where the heart took root. */
export const HEART = 11;
/** How far down it stands: it covers whoever is higher. */
export const HEART_DEPTH = 4;

/** From its neck, where what it wears on its head is held: see the clips `head` of the biomes. */
export const HAT = { x: 46, y: 54 } as const;

/** Its eye, at night. */
export const BEAST_EYE: Light = { radius: 40, color: 0xffe0a0, night: 0.9, halo: 0, up: 0 };

/** Ticks from when it is given something until its mouth shuts on it. Until then, nothing of what it does to it is seen. */
export const SWALLOWS = 13;

/** The fire it breathes after a chilli, from its nose on, and in which ticks of its gesture. */
export const BREATH = {
  from: 31,
  to: 44,
  light: { radius: 70, color: 0xffa050, night: 1, halo: 0.25, up: 0 },
} as const;
/** The sparks that its nose throws while it hurries. */
export const SPARKS: Light = { radius: 34, color: 0xffa050, night: 0.9, halo: 0, up: 0 };

/** What the beast goes on doing. In `content` it has more than half its food, and in `trot` even more. In `full` nothing more fits in it and somebody is at its mouth. In `run` it hurries because of what it ate. `hungry` still walks, and `stop` is what it does when there is nothing left to eat. At the pass it does not walk: it waits, and the last night it braces itself. Beside the village it lies down and dozes. */
export type Mood =
  | 'rest'
  | 'doze'
  | 'wait'
  | 'brace'
  | 'walk'
  | 'content'
  | 'trot'
  | 'full'
  | 'run'
  | 'hungry'
  | 'stop'
  | 'arrive'
  | 'die';

/** What it does once, over its mood. */
export type Reaction =
  | 'halt'
  | 'eat'
  | 'eatChili'
  | 'eatPumpkin'
  | 'eatOnion'
  | 'pain'
  | 'go'
  | 'pleased'
  | 'sigh'
  | 'refuse'
  | 'shun'
  | 'talk'
  | 'thanks'
  | 'cower'
  | 'sing';

/** What its head shows, and the sound each mood starts with. */
export const BEAST_CLIPS: Readonly<Record<Mood, Clip>> = {
  rest: play('beast.rest'),
  doze: play('beast.doze'),
  walk: stride('beast.walk'),
  content: stride('beast.content'),
  trot: stride('beast.trot'),
  full: stride('full-beast.calm'),
  run: stride('beast.run'),
  hungry: play('beast.hungry'),
  wait: play('beast.wait'),
  brace: play('beast.brace'),
  stop: play('beast.stop'),
  arrive: play('beast.arrive'),
  die: play('beast.die'),
};
export const BEAST_SOUNDS: Readonly<Record<Mood, Cue>> = {
  rest: 'silent',
  // Lying down is what sounds.
  doze: 'silent',
  // Its steps are what sounds.
  walk: 'silent',
  // Becoming it is what sounds: from a trot it also gets here, and that is no good news.
  content: 'silent',
  trot: 'beastSnort',
  // What it does not want is what sounds.
  full: 'silent',
  run: 'beastRun',
  hungry: 'beastRumble',
  // Getting there is what sounds, and the night that falls.
  wait: 'silent',
  brace: 'silent',
  stop: 'beastHungry',
  // The end of the journey sounds at the same time.
  arrive: 'silent',
  die: 'silent',
};
export const BEAST_GESTURES: Readonly<Record<Reaction, Clip>> = {
  halt: play('beast.halt'),
  eat: play('beast.eat'),
  eatChili: play('beast.eatChili'),
  eatPumpkin: play('beast.eatPumpkin'),
  eatOnion: play('crying-beast.eats'),
  pain: play('beast.pain'),
  go: play('beast.go'),
  pleased: play('beast.pleased'),
  sigh: play('beast.sigh'),
  refuse: play('full-beast.refuse'),
  shun: play('full-beast.shun'),
  // To whoever plays for the first time: see guide/.
  talk: play('beast.talk'),
  thanks: play('beast.thanks'),
  cower: play('twilight-beast.cower'),
  sing: play('twilight-beast.sing'),
};

/** Each time that two of its feet touch the ground. Its legs and its head already show it. */
export const STEP: Act = { show: null, clip: null, sound: 'beastStep' };

/** When it lies down, its feet go under its shell, which comes closer to the ground. */
export const LIES = { feet: { x: 12, y: 20 }, shade: 7 } as const;

/** Around each foot that lands while it hurries. Its step already sounds. */
export const DUST = play('hurry.dust');

/** The flowers of its moss, over its head. As those of its shell, they are open while it is content. */
export const CROWN = play('beast.crown');

/** It goes on crying after an onion, and meanwhile it is half as hungry. */
export const CRIES = play('sobs.drips');

/** In the menu, where nobody feeds it: what it does now and then, one after another, and the seconds between them. */
export const ALONE = { does: ['sigh', 'pleased'], every: 6.5 } as const satisfies {
  does: readonly Reaction[];
  every: number;
};

/** What no event tells. Eating is in that of feeding it, and most of its pain in that of the blow to the heart. */
export const beast = {
  go: { show: null, clip: null, sound: 'beastSnort', beast: 'go' },
  pain: { show: null, clip: null, sound: 'beastPain', beast: 'pain' },
  /** It becomes content: its shell flowers and what is planted grows faster. It first finishes what it chews. */
  pleased: { show: null, clip: null, sound: 'beastPleased', after: SWALLOWS, beast: 'pleased' },
  /** It no longer is, and its flowers shut. */
  sigh: { show: null, clip: null, sound: 'beastSigh', beast: 'sigh' },
  /** It gets some life back, and its heart shows it. */
  heal: { show: null, clip: 'heart.heal', sound: 'beastHeal', after: SWALLOWS },
  /** The night falls on the road: the lanterns are lit from its heart out, and the air gets cold. */
  fears: { show: null, clip: null, sound: 'nightfall', beast: 'cower' },
  /** It ends: it stretches to the light, and sings when its mouth opens. */
  sings: { show: null, clip: null, sound: 'beastSing', beast: 'sing' },
} as const satisfies Record<string, Act>;

/** It sees another biome ahead, and gets into it. */
export const NEW_LAND = { sound: 'onward' } as const satisfies { sound: Cue };

/** How the journey ends. */
export const JOURNEY_SOUNDS: Readonly<Record<keyof typeof Phase, Cue>> = {
  Lobby: 'silent',
  Playing: 'silent',
  Won: 'victory',
  Lost: 'defeat',
};
