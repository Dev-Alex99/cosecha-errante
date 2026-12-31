import { isDifficulty, type Difficulty } from './config.ts';
import {
  Biome,
  Boon,
  Building,
  Crop,
  ENEMIES,
  EnemyKind,
  Shot,
  Upgrade,
  isBoon,
  isUpgrade,
  type BoonId,
  type UpgradeId,
} from './content/index.ts';
import type { PlayerInput } from './movement.ts';
import type { RunState } from './run.ts';

/**
 * Tramas binarias = juego (inputs y snapshots, que están en snapshot.ts). Tramas de texto = control (JSON).
 */
const INPUT_BYTES = 12;

/**
 * Raise it with any change to the shape of the messages, inputs or snapshots: two versions do not fail when they talk,
 * they read garbage. New content does not need it. format.test.ts fails if you forget.
 */
const FORMAT = 19;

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
export const PROTOCOL_VERSION = `${FORMAT}-${fingerprint(JSON.stringify([Crop, EnemyKind, Shot, Upgrade, Biome, Boon, Building, STATES]))}`;

/** How long the server keeps the seat of a player without a connection. The client tries to come back for as long. */
export const SEAT_GRACE_MS = 45_000;

/** What a player asks of the game itself. `GameHost.command` runs them, on the server and alone. */
export type GameCommand =
  | { t: 'start' }
  | { t: 'restart' }
  /** Only from the leader and while nobody plays. A restart keeps it. */
  | { t: 'difficulty'; difficulty: Difficulty }
  | { t: 'upgrade'; upgrade: UpgradeId }
  /** For what the whole team gets at dawn. */
  | { t: 'boon'; boon: BoonId }
  /** At the village: whether the beast can go on. It leaves when enough of them say so. */
  | { t: 'ready'; ready: boolean };

/** The others are about the room, so alone they do nothing. */
export type ClientMessage =
  | GameCommand
  | { t: 'create'; name: string }
  | { t: 'join'; name: string; code: string }
  | { t: 'resume'; code: string; token: string }
  /** Gives the seat up at once. Without it, a closed connection keeps the seat for a while. */
  | { t: 'leave' };

export const encodeCommand = (m: ClientMessage): string => JSON.stringify({ v: PROTOCOL_VERSION, ...m });

/** How to read each one from what arrives, or null if a field is not what it should be. */
const GAME_COMMANDS: {
  readonly [T in GameCommand['t']]: (raw: Record<string, unknown>) => Extract<GameCommand, { t: T }> | null;
} = {
  start: () => ({ t: 'start' }),
  restart: () => ({ t: 'restart' }),
  difficulty: ({ difficulty }) => (isDifficulty(difficulty) ? { t: 'difficulty', difficulty } : null),
  upgrade: ({ upgrade }) => (isUpgrade(upgrade) ? { t: 'upgrade', upgrade } : null),
  boon: ({ boon }) => (isBoon(boon) ? { t: 'boon', boon } : null),
  ready: ({ ready }) => (typeof ready === 'boolean' ? { t: 'ready', ready } : null),
};
const isGameCommandName = (t: unknown): t is GameCommand['t'] =>
  typeof t === 'string' && Object.hasOwn(GAME_COMMANDS, t);

export const isGameCommand = (m: ClientMessage): m is GameCommand => isGameCommandName(m.t);

/**
 * Text comes from anyone: returns null unless it is a well-formed command, with only the fields the command has.
 * The commands that open a session check the version before anything else, because the rest may have changed with it.
 */
export function parseCommand(text: string): ClientMessage | 'outdated' | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const fields = raw as Record<string, unknown>;
  const { t, v, name, code, token } = fields;
  if ((t === 'create' || t === 'join' || t === 'resume') && v !== PROTOCOL_VERSION) return 'outdated';
  if (isGameCommandName(t)) return GAME_COMMANDS[t](fields);
  switch (t) {
    case 'create':
      return typeof name === 'string' ? { t, name } : null;
    case 'join':
      return typeof name === 'string' && typeof code === 'string' ? { t, name, code } : null;
    case 'resume':
      return typeof code === 'string' && typeof token === 'string' ? { t, code, token } : null;
    case 'leave':
      return { t };
    default:
      return null;
  }
}

export interface RosterEntry {
  id: number;
  name: string;
  online: boolean;
}

export type ErrorReason =
  | 'full'
  | 'not-found'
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

export function decodeInput(b: Uint8Array): PlayerInput | null {
  if (b.byteLength !== INPUT_BYTES) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return {
    seq: v.getUint32(0),
    mx: v.getInt8(4),
    my: v.getInt8(5),
    ax: v.getInt16(6),
    ay: v.getInt16(8),
    buttons: v.getUint8(10),
    crop: v.getUint8(11),
  };
}
