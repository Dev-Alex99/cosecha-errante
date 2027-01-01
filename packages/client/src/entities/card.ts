import {
  Stage,
  TALL,
  type Deed,
  type EnemyKind,
  type PlayerStats,
  type PlotView,
  type ShellStats,
  type ShotKind,
  type StateOf,
  type Seeds,
} from '@ce/shared';
import type { ClipName } from '../art/atlas.ts';
import type { Clip, Overlay } from '../render/clips.ts';
import type { Fx } from '../render/fx.ts';
import type { Light } from '../render/lights.ts';
import type { Cue } from '../sound/audio.ts';
import type { Reaction } from './beast.ts';
import type { News } from './pass.ts';

// The card of each entity says how it looks, what light it gives and how it sounds. A missing part does not compile.
// What is not seen, lit or heard is said too: `null` for the first two, and for a sound `silent` or `missing`.

/** What is seen of something that happens at a point. `a` is the data of its event. */
export type Show = (fx: Fx, x: number, y: number, a: number) => void;

/** Something that happens once. */
export interface Act {
  show: Show | null;
  /**
   * Plays whole at that point, even if whoever did it is gone. Null if something else already shows it or there is
   * nothing to see. Without it, the drawing is still to be done: `pnpm arte faltan` lists it. The same always, or one
   * for each `a`.
   */
  clip?: ClipName | null | ((a: number) => ClipName);
  /** Its clip lies on the floor: whoever is there stands on it. */
  flat?: true;
  /** What crosses the floor with it. Whoever has asked for less movement does not see it. */
  ring?: ClipName;
  /** What the beast does with its head meanwhile. */
  beast?: Reaction;
  /** The beast eats something of the crop `a` that it will taste for a while: see `Savour`. */
  savours?: true;
  /** Ticks that it waits to be seen and heard, only for what is known by comparing two snapshots. */
  after?: number;
  /** The same always, or one for each `a`. */
  sound: Cue | ((a: number) => Cue);
}
export const clipFor = ({ clip }: Act, a: number): ClipName | null | undefined =>
  typeof clip === 'function' ? clip(a) : clip;
export const soundOf = ({ sound }: Act, a: number): Cue => (typeof sound === 'function' ? sound(a) : sound);

/** A place to which somebody aims. */
export interface Spot {
  /** Pixels away, to where they aim plus those radians. */
  ahead: number;
  turn: number;
  /** Pixels over the ground. */
  up: number;
  /** Ticks from when they do it. */
  after: number;
}

/**
 * What a player does, seen on their body too. In `show`, `a` is where they aim, from 0 to 255. One's own starts with the
 * key and that of the others when they are drawn doing it, about 100 ms late.
 */
export interface DeedCard extends Act {
  /** Null if the body shows it in another way. */
  gesture: Clip | null;
  /** Where its clip plays. Without it, once and at their feet. */
  spots?: readonly Spot[];
}

export interface Burning {
  /** Over the body, again and again. */
  clip?: ClipName | null;
  /** From time to time, while it lasts. */
  show: Show | null;
  /** In place of its own. */
  light: Light;
  /** Again and again. */
  sound: Cue;
}

/** Somebody so heavy that each of its steps is seen and heard. */
export interface Treads<State extends PropertyKey = string> {
  /** The states in which it walks like that. Their clips repeat. */
  states: readonly State[];
  /** Ticks of that clip until its weight falls for the first time, and between one time and the next. */
  from: number;
  every: number;
  show: Show | null;
  /** What stays on the ground there. */
  leaves?: ClipName;
  sound: Cue;
}

/** What moves in a boss while its clip holds a pose. Somebody so big has few drawings of each one: they take too much. */
export interface Vigour<State extends PropertyKey = string> {
  /** How much what shines on it goes down between two of its beats, up to 127. */
  dims: number;
  /** The colours that stay as they are then, as a tint: only with its red, fire is redder. None by default. */
  keeps?: number;
  /** The light of what it is gathering, brighter the closer its blow is. */
  gathers: Light;
  /** How strained it is while it does that, from 0 to 1. What warns of a blow is not here: it goes from 0 to 1 by itself. */
  strains: Readonly<Partial<Record<State, number>>>;
  /** What starts as a blow of its own lands, besides what follows it in the same clip. */
  lands: Readonly<Partial<Record<State, true>>>;
  /** What comes out of it all the time, and more the more strained it is. In `a`, from 0 to 1. */
  sheds: Show;
}

export interface BossWords<State extends PropertyKey = string> {
  /** When it comes. */
  comes: News;
  /** When the night should be over and its blows start to grow, and what is seen and heard of it then. */
  rages: News;
  roars?: Act;
  /** Of one that does not die: what is said with the dawn, once it has gone. */
  ends?: string;
  /** Next to the clock, after "amanece cuando caiga". */
  name: string;
  /**
   * It is so tall that it is where the news are written. Those who climb over in its night are said only beside their
   * edge (edges.ts), and the dawn is written once it has fallen: after these seconds.
   */
  quiet?: number;
  /** What is good to know the first time that it does each thing. If it names a crop, it is one that the beast carries. */
  tips: Readonly<Partial<Record<State, string | ((seeds: Seeds) => string)>>>;
  /** Which of those are of use only while it does that: they do not wait for the usual news to go away. */
  now?: Readonly<Partial<Record<State, true>>>;
}

/** What the part of the code of a boss, or of a crop that not everybody carries, brings of them. See `addCards`. */
export interface LateCards {
  enemies: { readonly [K in EnemyKind]?: EnemyCard<StateOf<K>> };
  shots?: Readonly<Partial<Record<ShotKind, ShotCard>>>;
  /** What is seen of its blows on the ground: by who strikes, as `Ev.Slam` says. */
  slams?: Readonly<Record<number, Act>>;
  /** That of a pumpkin with a wick. */
  boom?: Act;
}

/** One entry for each state its file in shared declares. */
export interface EnemyCard<State extends PropertyKey = string> {
  clips: Readonly<Record<State, Clip>>;
  /** Of one whose life comes in layers: the same with one less, two less and so on. */
  bare?: readonly Readonly<Record<State, Clip>>[];
  /** What is seen and heard of the first one that it loses, and of the rest. */
  peels?: readonly [first: Act, rest: Act];
  /** When it gets into the game. Its clip is seen in place of that of its first state, while it does nothing else. */
  birth: { clip?: ClipName | null; sound: Cue };
  /** What is seen and heard of each blow it takes, and what goes over its body meanwhile. */
  struck: Act;
  hurt: Overlay;
  /** Over whatever it is doing, for as long as it burns. */
  burning: Burning;
  death: Omit<Act, 'clip'> & { clip?: ClipName | null };
  /** Radius of the circle that shows where the blow of a state will land, or from which one to which one. */
  rings: Readonly<Partial<Record<State, number | readonly [from: number, to: number]>>> | null;
  /**
   * Half of how wide the way is that it is about to run over in that state, as a straight line up to its `Shot.Rush`.
   * Whoever is in it is who the warning is for.
   */
  lanes?: Readonly<Partial<Record<State, number>>>;
  /** The states in which it goes for the heart because nobody is near: it stands out until someone attends it. */
  alarms: Readonly<Partial<Record<State, true>>> | null;
  light: Light | null;
  /** Pixels from its middle down to its feet, if it is not as small as the rest. */
  feet?: number;
  /** Of a boss, where it cries: pixels from its feet to the middle of its eyes, ahead and up. */
  eyes?: { ahead: number; up: number };
  /** One for each way that it has of walking. */
  treads?: readonly Treads<State>[];
  vigour?: Vigour<State>;
  /** What happens once in a state of a boss, that many ticks into it. */
  moments?: Readonly<Partial<Record<State, { at: number; show: Show }>>>;
  /** The part of all its life that a boss gets back at the end of a state: its health says so before it does. */
  regains?: Readonly<Partial<Record<State, number>>>;
  /** The states of a boss in which it is under the shell, and for how many ticks: the music is heard from there. */
  beneath?: Readonly<Partial<Record<State, number>>>;
  /** Where a boss that has hidden is about to come back, from when it is known. */
  returns?: Act;
  /** What is said of a boss. */
  words?: BossWords<State>;
  /** What is seen again and again from its middle while a state lasts. */
  goesOn?: Readonly<Partial<Record<State, Show>>>;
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

/** Null when nothing grows there. */
export function growthOf({ stage, progress }: PlotView): Growth | null {
  const growth = GROWTH[stage as keyof typeof GROWTH];
  return growth === 'sprout' && progress > TALL ? 'tall' : growth;
}

export interface Loot {
  /** On the ground, in the store and on its way to the mouth. */
  lie: Clip;
  /** On the ground too, when it is about to disappear. */
  last: Clip;
  drop: Act;
  /** It falls next to others of its crop, which become one more. */
  joins: Act;
  /** When it starts to be `last`. */
  expiring: Act;
  /** Nobody picked it up. */
  lost: Act;
}

/**
 * What a restless plant does when it is about to wake up, one after another: it stands up, pushes and takes a breath,
 * which ends when it wakes up. Before that it does what `clips.restless` says. `entities/waking.ts` says when.
 */
export interface WakingCard {
  rises: Clip;
  bursts: Clip;
  gathers: Clip;
  /** What crosses the floor when it wakes up. */
  ring: ClipName;
  /** Its fruit asleep, half awake and wide awake, for the dial that says how long is left. */
  face: ClipName;
  /** Of the light in the cracks, of what goes along the ground and of the tips of its roots. */
  color: number;
}

/** How a plant leaves its plot: a player takes it, a locust finishes it or it wakes up. */
export type Ending = 'harvested' | 'eaten' | 'awaken';

export interface CropCard {
  /** As small as it is in the store of the interface: 6x6, with the letters of `BEAD_COLORS` (growth/pieces.ts). */
  bead: string;
  clips: Readonly<Record<Growth, Clip>>;
  /** Ripe, while the beast watches over it: it nods, it is asleep and it stretches. See render/vigil.ts. */
  asleep: ClipName;
  waking: WakingCard;
  /** Each one plays whole in the middle of the plot. Without one, it is still to be drawn. */
  endings: Readonly<Partial<Record<Ending, ClipName | null>>>;
  /** Harvested. */
  pickup: Loot;
  lights: Readonly<Record<Growth, Light | null>>;
  /** Each one plays once, when its stage starts. */
  sounds: Readonly<Record<Growth | 'awaken', Cue>>;
  /** The beast eats it. */
  given: Act;
  /** The same when it is full, and would do nothing else to it. */
  refused: Act;
  /** A player eats it: what the key says that it does, and the colour of the crumbs. */
  eaten: { says: string; crumbs: number };
  /** A player uses it as a weapon. */
  use: DeedCard;
}

export interface ShotCard {
  clip: Clip;
  /** Its last moments, if it goes away little by little: from how many ticks before the end. */
  ends?: { clip: Clip; ticks: number };
  /** It lies on the ground, whoever walks over it covers it and the night does not touch it. */
  flat?: true;
  /** How much of its body is seen, from 0 to 1, if the ground is seen through it. What shines of it is seen whole. */
  sheer?: number;
  /** What of it goes over whoever is there, and its end, as sheer as the rest. */
  front?: { clip: Clip; ends: Clip };
  /** How big it is, and how much is seen of its body and of its front while something on the ground there warns or hurts. */
  yields?: { rx: number; ry: number; body: number; front: number };
  /** It was another until it landed, and it ends in something that is seen: it is there from one to the other, without a gap. */
  waits?: true;
  /** It is thrown up in the air: how many pixels it goes up, and the ticks until it lands. */
  arc?: { ticks: number; height: number };
  light: Light | null;
  /** When it leaves. */
  sound: Cue;
  /** It got to the end without hitting anybody. */
  spent: Act;
  /** It hurts somebody and goes on, on its way out of them. `a` is where to, as where a player aims. Null if it cannot. */
  through: Act | null;
  /** What it adds to the blow where it ends on somebody, on the side it came from. `a`, as in `through`. Null if nothing. */
  lands: Act | null;
  /** What follows it, or null. */
  tail: Tail | null;
}

export interface Tail {
  /** From the closest one. */
  clips: readonly Clip[];
  /** Ticks of its flight between one and the next. */
  every: number;
  /** Ticks that the whole flight lasts: it does not start behind whoever fires. */
  life: number;
}

/** What a player goes on doing: `help` is raising a teammate, `away` having no connection, and the last two the end. */
export type Bearing = 'rest' | 'walk' | 'dash' | 'down' | 'help' | 'away' | 'cheer' | 'grieve';

export interface PlayerCard {
  color: number;
  clips: Readonly<Record<Bearing, Clip>>;
  light: Light;
  /** Each one plays once, when they start doing it. */
  sounds: Readonly<Record<Bearing, Cue>>;
}

export interface UpgradeCard {
  icon: ClipName;
  /** What changes, in one line. From the numbers of the game, so that it never says others. */
  text(before: PlayerStats, after: PlayerStats): string;
  /** Of those of the workshop: what it takes away, as short and as clear. */
  loses?(before: PlayerStats, after: PlayerStats): string;
}

/** Something the team chose for the shell. What stays there of it is drawn by `Works` (render/works.ts). */
export interface BoonCard {
  icon: ClipName;
  /** What changes, in one line. From the numbers of the game, as that of an upgrade. */
  text(before: ShellStats, after: ShellStats): string;
  /** When it is chosen, and where it is seen. */
  gained: Act;
  at: { readonly x: number; readonly y: number };
}

/** `Use` is in the card of each crop. */
export type DeedCards = Readonly<Record<Exclude<keyof typeof Deed, 'None' | 'Use'>, DeedCard>>;
