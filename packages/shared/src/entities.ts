import type { Mover } from './movement.ts';

export const Phase = { Lobby: 0, Playing: 1, Won: 2, Lost: 3 } as const;
export const Shot = { Pebble: 0, Kernel: 1, Bomb: 2, Spit: 3, EnemyKernel: 4 } as const;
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
  crop: number;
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
}

export interface Plot {
  stage: number;
  crop: number;
  t: number;
}

export interface Enemy {
  id: number;
  kind: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  kx: number;
  ky: number;
  /** Preparación del ataque: el jugador ve venir el golpe. */
  windup: number;
  cooldown: number;
  charge: number;
  dx: number;
  dy: number;
  burn: number;
  hurt: number;
  lastHitBy: number;
}

export interface Projectile {
  id: number;
  kind: number;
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
  crop: number;
  x: number;
  y: number;
  life: number;
}
