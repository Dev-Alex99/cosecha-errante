import type { AwakenedKind, CropKind } from './ids.ts';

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
}

interface EnemyBase {
  name: string;
  hp: number;
  speed: number;
  radius: number;
  damage: number;
  /** Neither stays on the shell nor drags its feet over it. */
  flies: boolean;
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

export type EnemyDef = ParasiteDef | AwakenedDef | BossDef;
