import {
  BEAST,
  DAY_TICKS,
  NIGHT_TICKS,
  PICKUP,
  PLAYER,
  PLOTS,
  Stage,
  isDifficulty,
  type Difficulty,
} from './config.ts';
import {
  CROPS,
  Crop,
  ENEMIES,
  EnemyKind,
  Shot,
  Upgrade,
  isUpgrade,
  type CropKind,
  type ShotKind,
  type UpgradeId,
} from './content/index.ts';
import { Deed, Ev, type GameEvent } from './entities.ts';
import type { Mover, PlayerInput } from './movement.ts';
import type { RunState } from './run.ts';
import type { World } from './world.ts';

/**
 * Tramas binarias = juego (inputs y snapshots). Tramas de texto = control (JSON).
 * Cada snapshot es completo: no hay deltas que se puedan desincronizar.
 */
const POS = 16; // 1/16 de píxel
const ACK_OFFSET = 4;
const INPUT_BYTES = 12;

/**
 * Raise it with any change to the shape of the messages, inputs or snapshots: two versions do not fail when they talk,
 * they read garbage. New content does not need it. format.test.ts fails if you forget.
 */
const FORMAT = 9;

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
export const PROTOCOL_VERSION = `${FORMAT}-${fingerprint(JSON.stringify([Crop, EnemyKind, Shot, Upgrade, STATES]))}`;

/** How long the server keeps the seat of a player without a connection. The client tries to come back for as long. */
export const SEAT_GRACE_MS = 45_000;

/** What a player asks of the game itself. `GameHost.command` runs them, on the server and alone. */
export type GameCommand =
  | { t: 'start' }
  | { t: 'restart' }
  /** Only from the leader and while nobody plays. A restart keeps it. */
  | { t: 'difficulty'; difficulty: Difficulty }
  | { t: 'upgrade'; upgrade: UpgradeId };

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

export interface PlayerView extends Mover {
  id: number;
  aim: number;
  hp: number;
  crop: CropKind;
  downed: boolean;
  moving: boolean;
  invuln: boolean;
  absent: boolean;
  revive: number;
  kills: number;
  /** What they started to do, with which crop, and the ticks since then when the snapshot left. None after 255. */
  deed: Deed;
  deedCrop: CropKind;
  deedAge: number;
}
export interface EnemyView {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  /** One of those its file declares, and the ticks it had been in it when the snapshot left: 255 is that or more. */
  state: string;
  age: number;
  hurt: boolean;
  burning: boolean;
}
export interface ShotView {
  id: number;
  kind: ShotKind;
  owner: number;
  x: number;
  y: number;
  life: number;
}
export interface PickupView {
  id: number;
  crop: CropKind;
  x: number;
  y: number;
  /** What is left of it, from 1 to 0. */
  life: number;
}
export interface PlotView {
  stage: number;
  crop: CropKind;
  progress: number;
}

export interface Snapshot {
  tick: number;
  ack: number;
  phase: number;
  night: boolean;
  clock: number;
  day: number;
  beastHp: number;
  food: number;
  walk: number;
  /** Ticks that it will still hurry for, more or less. 0 only if it does not. */
  haste: number;
  progress: number;
  stock: number[];
  players: PlayerView[];
  plots: PlotView[];
  enemies: Map<number, EnemyView>;
  shots: Map<number, ShotView>;
  pickups: Map<number, PickupView>;
  events: GameEvent[];
}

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

const scratch = new DataView(new ArrayBuffer(16384));
/** Lists are counted with one byte, so only the first of a longer one travel. */
const MAX_LIST = 255;
const stageTicks = (stage: number, crop: CropKind): number => {
  const { grow, ripe, restless } = CROPS[crop];
  return stage === Stage.Growing ? grow : stage === Stage.Ripe ? ripe : restless;
};
const byte = (n: number): number => Math.max(0, Math.min(255, Math.round(n)));

/** Serializa el mundo una sola vez; `withAck` hace la copia personal de cada jugador. */
export function encodeSnapshot(w: World): Uint8Array {
  const v = scratch;
  let o = 0;
  const u8 = (n: number): void => {
    v.setUint8(o, n);
    o += 1;
  };
  const u16 = (n: number): void => {
    v.setUint16(o, n);
    o += 2;
  };
  const pos = (n: number): void => {
    v.setInt16(o, Math.max(-32768, Math.min(32767, Math.round(n * POS))));
    o += 2;
  };

  v.setUint32(0, w.tick);
  v.setUint32(ACK_OFFSET, 0);
  o = 8;
  u8(w.phase | (w.night ? 128 : 0));
  u8(byte((w.clock / (w.night ? NIGHT_TICKS : DAY_TICKS)) * 255));
  u8(Math.min(255, w.day));
  u16(Math.ceil(w.beastHp));
  u8(byte(w.food));
  u8(byte(w.walkSpeed() * 100));
  u8(byte(Math.ceil((w.haste / BEAST.hasteMax) * 255)));
  u16(Math.min(65535, Math.round((w.distance / BEAST.journey) * 65535)));
  u8(w.stock.length);
  for (const s of w.stock) u16(Math.min(65535, s));

  u8(w.players.size);
  for (const p of w.players.values()) {
    const m = p.mover;
    u8(p.id);
    u8((p.downed ? 1 : 0) | (p.moving ? 2 : 0) | (p.invuln > 0 ? 4 : 0) | (p.absent ? 8 : 0));
    pos(m.x);
    pos(m.y);
    u8(m.dashT);
    u8(m.dashCd);
    v.setInt8(o++, m.dashX);
    v.setInt8(o++, m.dashY);
    u8(m.fireCd);
    u8(m.useCd);
    u8(Math.round(((p.aim + Math.PI) / (Math.PI * 2)) * 255) & 255);
    u8(byte(Math.ceil(p.hp)));
    u8(p.crop);
    u8(byte((p.revive / PLAYER.reviveTicks) * 255));
    u16(Math.min(65535, p.kills));
    // There will never be 16 of either.
    u8(p.deed | (p.deedCrop << 4));
    u8(Math.min(255, w.tick - p.deedAt));
  }
  for (const pl of w.plots) {
    u8(pl.stage);
    u8(pl.crop);
    u8(pl.stage >= Stage.Growing ? byte((pl.t / stageTicks(pl.stage, pl.crop)) * 255) : 0);
  }
  const enemies = Math.min(MAX_LIST, w.enemies.length);
  u8(enemies);
  for (let i = 0; i < enemies; i++) {
    const e = w.enemies[i];
    u16(e.id);
    u8(e.kind);
    // Its place among those of its enemy, up to 64.
    const state = Object.keys(ENEMIES[e.kind].states).indexOf(e.state);
    u8((e.hurt > 0 ? 1 : 0) | (e.burn > 0 ? 2 : 0) | (state << 2));
    u8(Math.min(255, e.age));
    pos(e.x);
    pos(e.y);
    u8(byte((e.hp / e.maxHp) * 255));
  }
  const shots = Math.min(MAX_LIST, w.projectiles.length);
  u8(shots);
  for (let i = 0; i < shots; i++) {
    const s = w.projectiles[i];
    u16(s.id);
    u8(s.kind);
    u8(s.owner);
    pos(s.x);
    pos(s.y);
    u8(byte(s.life));
  }
  const pickups = Math.min(MAX_LIST, w.pickups.length);
  u8(pickups);
  for (let i = 0; i < pickups; i++) {
    const k = w.pickups[i];
    u16(k.id);
    u8(k.crop);
    pos(k.x);
    pos(k.y);
    u8(byte((k.life / PICKUP.life) * 255));
  }
  const events = Math.min(MAX_LIST, w.events.length);
  u8(events);
  for (let i = 0; i < events; i++) {
    const e = w.events[i];
    u8(e.type);
    pos(e.x);
    pos(e.y);
    u8(e.a);
    if (e.type === Ev.Hit) u8(e.target);
  }
  return new Uint8Array(v.buffer, 0, o);
}

export function withAck(snapshot: Uint8Array, ack: number): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(snapshot);
  new DataView(copy.buffer).setUint32(ACK_OFFSET, ack);
  return copy;
}

const lastDeed = (both: number, deedAge: number): Pick<PlayerView, 'deed' | 'deedCrop' | 'deedAge'> => ({
  deed: deedAge < 255 ? ((both & 15) as Deed) : Deed.None,
  deedCrop: (both >> 4) as CropKind,
  deedAge,
});

export function decodeSnapshot(b: Uint8Array): Snapshot {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let o = 8;
  const u8 = (): number => v.getUint8(o++);
  const i8 = (): number => v.getInt8(o++);
  const u16 = (): number => {
    const n = v.getUint16(o);
    o += 2;
    return n;
  };
  const pos = (): number => {
    const n = v.getInt16(o);
    o += 2;
    return n / POS;
  };

  // The ids are taken as they come: only a server with the same ones gets here, and the client checks them again.
  const head = u8();
  const s: Snapshot = {
    tick: v.getUint32(0),
    ack: v.getUint32(ACK_OFFSET),
    phase: head & 127,
    night: (head & 128) !== 0,
    clock: u8() / 255,
    day: u8(),
    beastHp: u16(),
    food: u8(),
    walk: u8() / 100,
    haste: (u8() / 255) * BEAST.hasteMax,
    progress: u16() / 65535,
    stock: Array.from({ length: u8() }, u16),
    players: [],
    plots: [],
    enemies: new Map(),
    shots: new Map(),
    pickups: new Map(),
    events: [],
  };
  for (let n = u8(); n > 0; n--) {
    const id = u8(),
      f = u8();
    s.players.push({
      id,
      downed: (f & 1) !== 0,
      moving: (f & 2) !== 0,
      invuln: (f & 4) !== 0,
      absent: (f & 8) !== 0,
      x: pos(),
      y: pos(),
      dashT: u8(),
      dashCd: u8(),
      dashX: i8(),
      dashY: i8(),
      fireCd: u8(),
      useCd: u8(),
      aim: (u8() / 255) * Math.PI * 2 - Math.PI,
      hp: u8(),
      crop: u8() as CropKind,
      revive: u8() / 255,
      kills: u16(),
      ...lastDeed(u8(), u8()),
    });
  }
  for (let i = 0; i < PLOTS.length; i++) {
    s.plots.push({ stage: u8(), crop: u8() as CropKind, progress: u8() / 255 });
  }
  for (let n = u8(); n > 0; n--) {
    const id = u16(),
      kind = u8() as EnemyKind,
      f = u8();
    s.enemies.set(id, {
      id,
      kind,
      hurt: (f & 1) !== 0,
      burning: (f & 2) !== 0,
      state: Object.keys(ENEMIES[kind]?.states ?? {})[f >> 2] ?? '',
      age: u8(),
      x: pos(),
      y: pos(),
      hp: u8() / 255,
    });
  }
  for (let n = u8(); n > 0; n--) {
    const id = u16();
    s.shots.set(id, { id, kind: u8() as ShotKind, owner: u8(), x: pos(), y: pos(), life: u8() });
  }
  for (let n = u8(); n > 0; n--) {
    const id = u16();
    s.pickups.set(id, { id, crop: u8() as CropKind, x: pos(), y: pos(), life: u8() / 255 });
  }
  for (let n = u8(); n > 0; n--) {
    const type = u8();
    s.events.push({ type, x: pos(), y: pos(), a: u8(), target: type === Ev.Hit ? u8() : 0 });
  }
  return s;
}
