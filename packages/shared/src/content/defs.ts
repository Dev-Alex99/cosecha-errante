import type { Enemy, Launched } from '../entities.ts';
import type { ShellStats } from '../shell.ts';
import type { PlayerStats } from '../stats.ts';
import type { World } from '../world.ts';
import type { AwakenedKind, BossKind, CropKind, ShotKind, UpgradeId } from './ids.ts';

/** What eating one unit does to the beast besides feeding it. */
export interface BeastEffect {
  /** Ticks it hurries for, added to those left. */
  haste?: number;
  /** Life it gets back, of what it has lost. */
  heal?: number;
  /**
   * It cries over the farm: the dry plots it waters, those closest to its heart first, and the ticks that all that grows
   * gains. For `lasts` ticks, added to those left, it is less hungry.
   */
  weeps?: { waters: number; grows: number; lasts: number };
}

/** What a unit does to whoever eats it: as with the beast, one thing each. Only the glutton does. */
export interface Meal {
  /** Life they get back. */
  heals?: number;
  /** Ticks they run for. */
  runs?: number;
  /** The next blow takes nothing from them. */
  guards?: true;
  /** It makes them cry: dry plots that it waters, the closest first, and how far. */
  weeps?: { waters: number; reach: number };
}

/** Everything a piece of content must have. A missing part does not compile. Times are in ticks. */
export interface CropDef {
  name: string;
  weapon: string;
  /** How far it gets, in units, and whether it falls where it is aimed: for whoever aims without a mouse. */
  reach: { range: number; lands: boolean };
  /** Ticks each stage lasts. */
  grow: number;
  ripe: number;
  restless: number;
  /** Units a ripe plant gives, and what one unit feeds the beast. */
  yield: number;
  food: number;
  /** Null if it only feeds it. */
  effect: BeastEffect | null;
  eaten: Meal;
  /** Units in the store when a game starts. */
  start: number;
  /** Whether the parasites sometimes leave one. */
  looted: boolean;
  /** What the plant becomes if nobody harvests it. */
  awakened: AwakenedKind;
  /**
   * What its weapon fires, if it fires something: the client shows it without waiting for the server. Pure. The player
   * points at (ax, ay), which is towards `aim`, and `stats` are theirs. Without this, what it does is in `USES` (minds/).
   */
  volley?(player: Shooter, at: { ax: number; ay: number }, stats: PlayerStats): Volley;
}

/** A shot as it leaves. Its path depends on nothing else. */
export interface ShotBirth {
  kind: ShotKind;
  angle: number;
  speed: number;
  life: number;
  damage: number;
}

/**
 * Where a player is and where they point. The whole player, and not a new `{ x, y }`: the engine gives the same shape to
 * all the objects that start like that, among them the list of plots, and with each volley it compiled again everything
 * that reads it. Whole games took twice as long.
 */
export interface Shooter {
  mover: { x: number; y: number };
  aim: number;
}

/** Shots on their way out. Whoever fires them puts the owner. */
export type Volley = Omit<Launched, 'owner'>[];

export interface ShotDef {
  /** The client of whoever fires it already shows it, so it does not draw the one from the server. */
  predicted: boolean;
  /**
   * For those that fly over everything until the end of their life. Without this, it hits the first one it touches. What
   * it does then is in `LANDINGS` (minds/).
   */
  lands?: true;
  /** That of an awakened plant: besides the players it hurts a boss, whatever its armour. */
  hurtsBosses?: true;
  /** For what stays in its place until its life ends, and touches nobody by itself. What it does is in `STAYS` (minds/). */
  stays?: true;
  /** For those that can go through somebody: the part of its blow, and of its push, that is left for the next one. */
  keeps?: number;
}

export interface EnemyState {
  /**
   * What it lasts, if it always lasts the same: 255 at most. `think` is what ends it; the client knows with this when
   * the blow it sees coming will land.
   */
  ticks?: number;
  /** Nothing hits it nor pushes it, as when it is underground. */
  untouchable?: true;
  /** What it takes from each blow meanwhile, in place of what its file says for all of them. */
  armour?: number;
  /** Times what the blow of an awakened plant does to it meanwhile. */
  frail?: number;
}

/** How far up or down the nearest part of a body is, if its middle is `dy` away. */
export const heightTo = ({ tall = 0 }: { tall?: number }, dy: number): number =>
  dy > 0 ? dy - Math.min(dy, tall) : dy;

interface EnemyBase<State extends string> {
  name: string;
  /** All it can be doing. It is born in the first one. The client draws each one in its own way (its card, in entities/). */
  states: Readonly<Record<State, EnemyState>>;
  hp: number;
  speed: number;
  radius: number;
  /** Of somebody big, who is seen standing: how far over its middle its body goes on. What comes from a side hits it there. */
  tall?: number;
  damage: number;
  /** Neither stays on the shell nor drags its feet over it. */
  flies: boolean;
  /** Nothing moves it: neither blows nor other enemies. */
  rooted?: true;
}

export interface ParasiteDef<State extends string = string> extends EnemyBase<State> {
  family: 'parasite';
  /** Part of the budget of the night that each one takes. */
  cost: number;
  /**
   * How often it comes on the first night, the second and so on, against the others: with 2, twice as many as one with
   * 1; with 0, none. The last number is also for the nights after it.
   */
  nights: readonly number[];
}

export interface AwakenedDef<State extends string = string> extends EnemyBase<State> {
  family: 'awakened';
  /** Its life comes in as many parts, and no blow takes more than what is left of one. */
  layers?: number;
  /** What it leaves when it dies. */
  crop: CropKind;
}

export interface BossDef<State extends string = string> extends EnemyBase<State> {
  /** It comes once, when the last night falls, however many enemies there are. That night does not end while it lives. */
  family: 'boss';
  /**
   * Of all the enemies of that night, the part whose place it takes: that much less comes over the edge. Its `hp` is for
   * each point of what they cost, so it is made for the team and the difficulty of the game.
   */
  takes: number;
  /** Times its life, for each difficulty and with 1, 2, 3 and 4 players. Without it, as `LAST_NIGHT.toughness` says. */
  toughness?: readonly (readonly number[])[];
  /** What it takes from each blow. */
  armour: number;
}

/** What waits by day with a part of the coming night inside. */
export interface NestDef<State extends string = string> extends EnemyBase<State> {
  family: 'nest';
  /** What it takes from each blow. One that is not stronger does nothing. */
  armour: number;
}

/**
 * What an enemy does, in its file of minds/. It is not part of its def because everybody needs its numbers and its states,
 * and only whoever runs the game needs this.
 */
export interface Mind<State extends string = string> {
  /** What it does each tick, once pushes, burns and the wait after an attack are counted. */
  think(w: World, e: Enemy<State>): void;
  /** Of a boss: a blow of `by`, or of NO_OWNER, has just taken that much life from it. It may still live after one that takes all it had. */
  struck?(e: Enemy<State>, damage: number, by: number, w: World): void;
  /** Of a boss: it has fallen, and what it did to the shell goes with it. */
  falls?(w: World): void;
  /** Of a boss: units of each crop of the journey that are left where it falls. */
  yields?: number;
  /** Of a nest: it has lost its life or night has fallen. From now on it lets out what it has. */
  crack?(e: Enemy<State>): void;
}
export type BossMind<State extends string = string> = Mind<State> & Required<Pick<Mind<State>, 'struck'>>;
export type NestMind<State extends string = string> = Mind<State> & Required<Pick<Mind<State>, 'crack'>>;

export interface UpgradeDef {
  name: string;
  /** What it helps with. While there are some left of each, an offer brings both. */
  family: 'weapon' | 'farm';
  /** The crop it speaks of, if it is only one: nobody is offered it if that one stays at home. */
  crop?: CropKind;
  /** The level of the workshop where it is made. It gives something and takes something, and an offer brings one at most. */
  crafted?: number;
  /** Whoever has one of the two is not offered the other: they change the same thing. It is enough for one to say it. */
  against?: UpgradeId;
  /** What each statistic of the player is multiplied by. */
  stats: Partial<PlayerStats>;
}

/** Somebody that a player can go as: they do something in another way, and pay for it. None is stronger than the rest. */
export interface GuestDef {
  name: string;
  /** The one of the inn that opens it. With 0 it is always there. */
  level: number;
  /** What they have in place of what everybody has. The upgrades multiply it all the same. */
  stats: Partial<PlayerStats>;
  /** Sings when they stand still: see song.ts. */
  sings?: true;
}

/** What a night that is over gives to the shell, for the whole team and until the end of the game. */
export interface BoonDef {
  name: string;
  /**
   * What each statistic of the shell gets on top of what it had, for each time that it is chosen: it is offered until there
   * are no more. Among all of them there have to be enough for a whole journey: see boons.test.ts.
   */
  levels: readonly Partial<ShellStats>[];
}

/** What the group can rebuild in the village, and keeps from one journey to the next. */
export interface BuildingDef {
  name: string;
  /** In front of its door, where the crops are handed over. */
  at: Readonly<Record<'x' | 'y', number>>;
  /** The ground it stands on, which nobody walks over. Null if nobody gets there. */
  walls: Readonly<Record<'left' | 'right' | 'top' | 'bottom', number>> | null;
  /** From the first one. Without any, it is a ruin that nobody can rebuild yet. */
  levels: readonly {
    /** Units of each crop. Besides, the relic of a boss. */
    needs: Readonly<Partial<Record<CropKind, number>>>;
    /** What each statistic of the shell gets on top of what it had. */
    adds: Partial<ShellStats>;
    /** The crops that a team can choose to carry from then on, besides the usual ones. */
    opens?: readonly CropKind[];
  }[];
}

/** One rule of the farm that is another way while the beast walks there. */
export interface BiomeDef {
  name: string;
  /** What changes, in a few words for the players. Null where everything is as always. */
  rule: string | null;
  /** Who comes in the last night there. Null: only the assaults do. */
  boss: BossKind | null;
  /** What a plant takes to grow, and what it stays ripe before it gets restless: times what the file of its crop says. */
  grow: number;
  ripe: number;
}

export type EnemyDef = ParasiteDef | AwakenedDef | BossDef | NestDef;

/** What an enemy takes from each blow while it does that. */
export const armourOf = (def: EnemyDef, state: string): number =>
  def.states[state].armour ?? ('armour' in def ? def.armour : 0);
