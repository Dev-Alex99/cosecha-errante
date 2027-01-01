import type { BiomeId, BoonId, CropKind, EnemyKind, FeatId, GuestId, ShotKind, UpgradeId } from './content/ids.ts';
import type { Grip, Mover } from './movement.ts';

export const Phase = { Lobby: 0, Playing: 1, Won: 2, Lost: 3 } as const;
/**
 * Where the stretch is. It ends at a pass, where the beast stops and waits: the night that falls with it there is the last
 * one. When it ends the beast goes on to the village (`Descent`) and lies down there until the next stretch starts. At the
 * end of the journey the light that comes in then is a lie: it goes out, and in `Return` the Queen comes back. With her the
 * game is won.
 */
export const Leg = { Road: 0, Pass: 1, LastNight: 2, Descent: 3, Village: 4, Return: 5 } as const;
export type Leg = (typeof Leg)[keyof typeof Leg];
/** The last night of a stretch, and at the end of the journey also what is left of it once the Queen is back. */
export const isLastNight = (leg: Leg): boolean => leg === Leg.LastNight || leg === Leg.Return;
/** The owner of a shot or a wound that is not from any player. */
export const NO_OWNER = 255;
/** What a player does by themselves is not here but in `Deed`. */
export const Ev = {
  Hit: 1,
  Kill: 2,
  Boom: 3,
  Plant: 5,
  Water: 6,
  Harvest: 7,
  Feed: 8,
  Awaken: 9,
  PlayerHurt: 10,
  Down: 11,
  Revive: 12,
  HeartHurt: 13,
  Eaten: 14,
  Slam: 15,
  Night: 16,
  Dawn: 17,
  Pickup: 18,
  /** Right after a harvest or a meal, if an upgrade of whoever did it made it better. */
  Bounty: 19,
  Feast: 20,
  /** Of the last night: in a moment they come over the edge, there. `a`: the kind of most of them. */
  Assault: 21,
  /** Right after watering, for each plant that the water of the well also reaches. `a`: its crop. */
  Spill: 22,
  /** At the door of a building, what somebody hands over. `a`: the crop, or the biome of the boss that left the relic. */
  Give: 23,
  Relic: 24,
  /** A level of it is finished. `a`: the building. */
  Built: 25,
  /** Right after a meal, for each dry plot that the tears of the beast water. `a`: its crop. */
  Weep: 26,
  /** Instead of `Hit`, for a blow that a layer has swallowed almost whole. */
  Dull: 27,
  /** From the remains of a boss, for each unit that leaps out of them. `a`: its crop. `target`: where to, see `spoilAt`. */
  Spoils: 28,
  /** Somebody feeds the beast from afar, in place of `Feed`. `a`: the crop. `target`: who, from whose hand it goes to there. */
  Toss: 29,
  /** Right after `Feed` or `Toss`, if whoever gave it had seasoned it. `a`: the crop. */
  Spice: 30,
  /**
   * Right after the harvests of whoever pulls out a whole bed, where they stood. `a`: how many more plots than one. It is
   * the last one that fits in the bits of `KIND` (wire.ts).
   */
  Haul: 31,
} as const;
/** Those whose `target` says something, and travels. */
export const hasTarget = (type: number): boolean =>
  type === Ev.Hit || type === Ev.Dull || type === Ev.Spoils || type === Ev.Toss;

/**
 * What a player starts to do, so that everybody can see who does it and since when. The last one stays until the next:
 * whoever draws it knows how long each one is seen.
 */
export const Deed = {
  None: 0,
  Fire: 1,
  /** The crop as a weapon. */
  Use: 2,
  Dash: 3,
  Plant: 4,
  Water: 5,
  Harvest: 6,
  Feed: 7,
  Fall: 8,
  Rise: 9,
  /** To a building of the village. */
  Give: 10,
  /** Again with each verse, until they do something else: see song.ts. */
  Sing: 11,
  /** A unit of the store, whoever has the appetite for it: see `Meal`. */
  Eat: 12,
} as const;
export type Deed = (typeof Deed)[keyof typeof Deed];

export interface GameEvent {
  type: number;
  x: number;
  y: number;
  a: number;
  /**
   * Of a `Hit` or a `Dull`, the kind of enemy it hit; of a `Toss`, who throws; of `Spoils`, where to.
   * In the rest it is 0 and does not travel: see `hasTarget`.
   */
  target: number;
}

export interface Player {
  id: number;
  mover: Mover;
  aim: number;
  crop: CropKind;
  hp: number;
  invuln: number;
  interactCd: number;
  /** What the interact key has done since it went down. */
  grip: Grip;
  downed: boolean;
  downT: number;
  revive: number;
  moving: boolean;
  /** The last thing they started to do, with which crop, and the first tick it is seen. */
  deed: Deed;
  deedCrop: CropKind;
  deedAt: number;
  /** Has a seat but no connection. Nothing touches them, and the team plays as if they were not there. */
  absent: boolean;
  kills: number;
  /** Who they go as. It does not change until the journey is over. */
  guest: GuestId;
  /** What they wear on top of the hat of always. It changes nothing but how they look. */
  hat: FeatId | null;
  /** Ticks without doing anything, of whoever sings: see song.ts. */
  still: number;
  /** The next blow takes nothing from them: see `Meal`. */
  guarded: boolean;
  /** What they have taken. `computeStats` says what it changes. */
  upgrades: readonly UpgradeId[];
  /** What they can take now: one of these. It waits, the same, until they take one. */
  offer: UpgradeId[];
  /** Of those in `World.choice`, the one they want for the team. They can change it until it closes. */
  vote: BoonId | null;
  /** The same at the village, of the lands that `roadsOf` gives: where they want the beast to go. */
  road: BiomeId | null;
  /** At the village: for them, the beast can go on. */
  ready: boolean;
}

export interface Plot {
  stage: number;
  crop: CropKind;
  /** Ticks of its own time in that stage. `paceOf` (systems/plots.ts) says how fast it goes. */
  t: number;
  /** The statistic of whoever watered it: how many times longer it stays restless. */
  patience: number;
  /** It was one of the first of its day, and the team has compost. */
  compost: boolean;
  /** Watered by whoever makes them grow wild: see `WILD`. */
  wild: boolean;
  /** Under the ice of the White Hunger: it neither grows nor wakes up, and nobody takes it, until water or fire melt it. */
  frozen: boolean;
}

/** `State`: the names its own file declares. */
export interface Enemy<State extends string = string> {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  kx: number;
  ky: number;
  /** What it is doing, and for how many ticks. `enter` (content/minds/moves.ts) changes both. */
  state: State;
  age: number;
  /** Ticks until it can start another blow. */
  cooldown: number;
  /**
   * Of a nest, the part of the budget of the night still inside. Of a boss, the parts of its life that it has lost; the Queen
   * also counts here the charges of a chain.
   */
  brood: number;
  /**
   * Where it goes, or where it will come out. Of the Rescoldo, `dx` counts the ticks until it calls the lava again, and of the
   * Queen, until she lays a nest.
   */
  dx: number;
  dy: number;
  /** Of the Queen of the nest, ticks that people have left her alone: each blow of theirs takes some away. */
  alone: number;
  burn: number;
  /** What burns on it goes slowly, with a low flame: that of whoever lives off slow fire. */
  embers: boolean;
  /** Ticks left with tears in its eyes: it does not start a blow, and walks more slowly. */
  crying: number;
  /** Of a boss, the ticks that it has cried lately: the tears last less and less. */
  wept: number;
  /** It was `wild` before it woke up. */
  thorns: boolean;
  hurt: number;
  lastHitBy: number;
}

export interface Projectile {
  id: number;
  kind: ShotKind;
  owner: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  damage: number;
  /** Enemies it can still hurt: it goes through all of them but the last. */
  hits: number;
  /** The id of the last one it touched, which it does not touch again, or 0. */
  struck: number;
  /**
   * How far it bursts, and for how many ticks what it leaves where it lands is there, or 0. They are those of whoever
   * launched it, even if they have gone since.
   */
  radius: number;
  leaves: number;
}
/** One on its way out. */
export type Launched = Omit<Projectile, 'id' | 'struck' | 'radius' | 'leaves'> &
  Partial<Pick<Projectile, 'radius' | 'leaves'>>;

/** What lies on the ground: one unit of a crop or several that fell together. */
export interface Pickup {
  id: number;
  crop: CropKind;
  x: number;
  y: number;
  /** The ticks that each unit has left, the oldest one first: to fall on others neither lengthens nor shortens them. */
  lives: number[];
  /** What a boss left: it does not run out. It is there until the beast leaves the village. */
  stays: boolean;
}
