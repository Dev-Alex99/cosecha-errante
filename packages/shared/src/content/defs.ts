import type { Enemy, Player, Projectile } from '../entities.ts';
import type { PlayerInput } from '../movement.ts';
import type { PlayerStats } from '../stats.ts';
import type { World } from '../world.ts';
import type { AwakenedKind, CropKind, ShotKind } from './ids.ts';

/** Everything a piece of content must have. A missing part does not compile. Times are in ticks. */
export interface CropDef {
  name: string;
  weapon: string;
  /** Ticks each stage lasts. */
  grow: number;
  ripe: number;
  restless: number;
  /** Units a ripe plant gives, and what one unit feeds the beast. */
  yield: number;
  food: number;
  /** Units in the store when a game starts. */
  start: number;
  /** Whether the parasites sometimes leave one. */
  looted: boolean;
  /** What the plant becomes if nobody harvests it. */
  awakened: AwakenedKind;
  /** The weapon. The unit is already spent. */
  use(w: World, p: Player, input: PlayerInput): void;
  /**
   * What `use` fires, if it only fires shots that go straight from the player: the client shows them without waiting for
   * the server. Pure, and `use` must fire the same.
   */
  volley?(aim: number): ShotBirth[];
}

/** A shot as it leaves. Its path depends on nothing else. */
export interface ShotBirth {
  kind: ShotKind;
  angle: number;
  speed: number;
  life: number;
  damage: number;
}

export interface ShotDef {
  /** The client of whoever fires it already shows it, so it does not draw the one from the server. */
  predicted: boolean;
  /** For those that fly over everything until the end of their life. Without this, it hits the first one it touches. */
  land?(w: World, s: Projectile): void;
}

interface EnemyBase {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  /** Neither stays on the shell nor drags its feet over it. */
  flies: boolean;
  /** What it does each tick, once pushes, burns and the wait after an attack are counted. */
  think(w: World, e: Enemy): void;
}

export interface ParasiteDef extends EnemyBase {
  family: 'parasite';
  /** Part of the budget of the night that each one takes. */
  cost: number;
  /** It comes from that night on, when the draw (0 to 1) is over that and there is no scarcer one it also reaches. */
  arrives: { day: number; over: number };
}

export interface AwakenedDef extends EnemyBase {
  family: 'awakened';
  /** What it leaves when it dies. */
  crop: CropKind;
}

export interface BossDef extends EnemyBase {
  family: 'boss';
}

export interface UpgradeDef {
  /** What each statistic of the player is multiplied by. */
  stats: Partial<PlayerStats>;
}

export type EnemyDef = ParasiteDef | AwakenedDef | BossDef;
