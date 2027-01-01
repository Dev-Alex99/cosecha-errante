import type { Difficulty } from './config.ts';
import {
  Biome,
  Boon,
  Building,
  Crop,
  ENEMIES,
  EnemyKind,
  Guest,
  Shot,
  Upgrade,
  type BiomeId,
  type BoonId,
  type FeatId,
  type GuestId,
  type UpgradeId,
} from './content/index.ts';
import type { PlayerInput } from './movement.ts';
import type { RunState } from './run.ts';
import type { Seeds } from './seeds.ts';

/**
 * Tramas binarias = juego (inputs y snapshots, que están en snapshot.ts). Tramas de texto = control (JSON).
 */
export const INPUT_BYTES = 12;

/**
 * Raise it with any change to the shape of the messages, inputs or snapshots: two versions do not fail when they talk,
 * they read garbage. New content does not need it. format.test.ts fails if you forget.
 */
const FORMAT = 36;

/** Short, because the server refuses long messages and all the names of 1.0 would not fit in one. FNV-1a. */
function fingerprint(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

const STATES = Object.entries(ENEMIES).map(([kind, { states }]) => [kind, Object.keys(states)]);

/**
 * What client and server compare. It changes by itself with every id and every state of an enemy, so a tab opened before
 * a deploy is told to reload instead of receiving content it does not have.
 */
export const PROTOCOL_VERSION = `${FORMAT}-${fingerprint(JSON.stringify([Crop, EnemyKind, Shot, Upgrade, Biome, Boon, Building, Guest, STATES]))}`;

/** How long the server keeps the seat of a player without a connection. The client tries to come back for as long. */
export const SEAT_GRACE_MS = 45_000;

/** What a player asks of the game itself. `GameHost.command` runs them, on the server and alone. */
export type GameCommand =
  | { t: 'start' }
  | { t: 'restart' }
  /** Only from the leader and before the start: another journey instead of the one that waits at the village. */
  | { t: 'anew' }
  /** Only from the leader and while nobody plays. A restart keeps it. */
  | { t: 'difficulty'; difficulty: Difficulty }
  /** The crops that the beast will carry: as the difficulty. */
  | { t: 'seeds'; seeds: Seeds }
  /** Who that player goes as, out of those that the inn has opened. As the difficulty, but each one says theirs. */
  | { t: 'guest'; guest: GuestId }
  /** What that player wears, out of what the group has won. Whenever they want. */
  | { t: 'hat'; hat: FeatId | null }
  | { t: 'upgrade'; upgrade: UpgradeId }
  /** For what the whole team gets at dawn. */
  | { t: 'boon'; boon: BoonId }
  /** At the village, with a lookout: where the beast goes from there. */
  | { t: 'road'; road: BiomeId }
  /** At the village: whether the beast can go on. It leaves when enough of them say so. */
  | { t: 'ready'; ready: boolean };

/** The others are about the room, so alone they do nothing. */
export type ClientMessage =
  | GameCommand
  | { t: 'create'; name: string }
  /**
   * The code of a room, or that of a village: then, the room where it is open, or a new one with it. `seat`: the one they
   * had there, whose upgrades are theirs, and `token`, that of then, which says that it is theirs.
   */
  | { t: 'join'; name: string; code: string; seat?: number; token?: string }
  | { t: 'resume'; code: string; token: string }
  /** Gives the seat up at once. Without it, a closed connection keeps the seat for a while. */
  | { t: 'leave' };

export const encodeCommand = (m: ClientMessage): string => JSON.stringify({ v: PROTOCOL_VERSION, ...m });

export interface RosterEntry {
  id: number;
  name: string;
  online: boolean;
}

export type ErrorReason =
  | 'full'
  | 'not-found'
  /**
   * There is no village with that code, it has something that this server does not understand and does not touch, or this
   * server keeps none now, although it may have.
   */
  | 'no-village'
  | 'strange-village'
  | 'villages-away'
  | 'busy'
  | 'bad-request'
  | 'room-failed'
  | 'outdated'
  /** The same seat was resumed from another connection. */
  | 'replaced'
  /** The server is shutting down, and the games end with it. */
  | 'restarting'
  /** The server ends when its rooms do, so it opens no more. */
  | 'draining'
  | 'too-many-rooms'
  | 'too-many-tries';

export type ServerMessage =
  | { t: 'welcome'; id: number; code: string; token: string; snapshotEvery: number }
  | { t: 'roster'; players: RosterEntry[] }
  | { t: 'run'; run: RunState }
  /**
   * The village of the group is kept, and this code opens it. `kept` is false if the last thing could not be written yet,
   * and with no code, if there is no place for another village. Alone it has none. Nobody is told of a village if the
   * server keeps none.
   */
  | { t: 'village'; code: string; kept: boolean }
  /** Always the last message: the server closes the connection after it. */
  | { t: 'error'; reason: ErrorReason };

export function encodeInput(i: PlayerInput): Uint8Array<ArrayBuffer> {
  const v = new DataView(new ArrayBuffer(INPUT_BYTES));
  v.setUint32(0, i.seq);
  v.setInt8(4, i.mx);
  v.setInt8(5, i.my);
  v.setInt16(6, i.ax);
  v.setInt16(8, i.ay);
  v.setUint8(10, i.buttons);
  v.setUint8(11, i.crop);
  return new Uint8Array(v.buffer);
}
