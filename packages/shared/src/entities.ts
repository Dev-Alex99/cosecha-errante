import type { CropKind, EnemyKind, ShotKind, UpgradeId } from './content/ids.ts';
import type { Mover } from './movement.ts';

export const Phase = { Lobby: 0, Playing: 1, Won: 2, Lost: 3 } as const;
/** The owner of a shot or a wound that is not from any player. */
export const NO_OWNER = 255;
export const Ev = {
  Hit: 1,
  Kill: 2,
  Boom: 3,
  Flame: 4,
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
  Dash: 19,
  Shoot: 20,
} as const;

export interface GameEvent {
  type: number;
  x: number;
  y: number;
  a: number;
}

export interface Player {
  id: number;
  mover: Mover;
  aim: number;
  crop: CropKind;
  hp: number;
  invuln: number;
  interactCd: number;
  downed: boolean;
  downT: number;
  revive: number;
  moving: boolean;
  /** Has a seat but no connection. Nothing touches them, and the team plays as if they were not there. */
  absent: boolean;
  kills: number;
  /** What they have taken. `computeStats` says what it changes. */
  upgrades: UpgradeId[];
  /** What they can take now: one of these. Nothing offers any yet. */
  offer: UpgradeId[];
}

export interface Plot {
  stage: number;
  crop: CropKind;
  t: number;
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
  /** What it is doing, and for how many ticks. `enter` (content/enemies/moves.ts) changes both. */
  state: State;
  age: number;
  /** Ticks until it can start another blow. */
  cooldown: number;
  dx: number;
  dy: number;
  burn: number;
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
}

export interface Pickup {
  id: number;
  crop: CropKind;
  x: number;
  y: number;
  life: number;
}
