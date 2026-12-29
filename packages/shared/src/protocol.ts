import { BitReader, BitWriter } from './bits.ts';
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
import { Deed, Ev, NO_OWNER, type GameEvent } from './entities.ts';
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
const FORMAT = 10;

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

/**
 * Bits of each thing. `BitWriter` keeps in its place what does not fit, and protocol.test.ts fails when an id does not.
 * A place is up to 512 pixels from the centre, more than what the farthest shot reaches; that of a player has 16 bits.
 */
const KIND = 5;
const STATE = 5;
const CROP = 4;
const STAGE = 3;
const PLACE = 14;
const OWNER = 3;
/** Every lone shot. The players go from 0. */
const NOBODY = 2 ** OWNER - 1;

const out = new BitWriter(16384);
const u8 = (n: number): void => out.put(n, 8);
const u16 = (n: number): void => out.put(n, 16);
/** One byte if it is less than 255, and three otherwise. */
const short = (n: number): void => {
  u8(n);
  if (n >= 255) u16(n);
};
/** From the middle of its range. */
const pos = (n: number, bits: number): void => out.put(Math.round(n * POS) + 2 ** (bits - 1), bits);
const place = ({ x, y }: { x: number; y: number }): void => {
  pos(x, PLACE);
  pos(y, PLACE);
};

/** Lists are counted with one byte, so only the first of a longer one travel. */
const MAX_LIST = 255;
function list<T>(items: readonly T[], write: (item: T) => void): void {
  const count = Math.min(MAX_LIST, items.length);
  u8(count);
  for (let i = 0; i < count; i++) write(items[i]);
}
/** Whoever is in a list was born after the one before it, and not long after: its id says how much was in between. */
function listWithIds<T extends { id: number }>(items: readonly T[], write: (item: T) => void): void {
  let last = 0;
  list(items, (item) => {
    short((item.id - last) & 0xffff);
    last = item.id;
    write(item);
  });
}

const stageTicks = (stage: number, crop: CropKind): number => {
  const { grow, ripe, restless } = CROPS[crop];
  return stage === Stage.Growing ? grow : stage === Stage.Ripe ? ripe : restless;
};
const byte = (n: number): number => Math.max(0, Math.min(255, Math.round(n)));

/** Serializa el mundo una sola vez; `withAck` hace la copia personal de cada jugador. */
export function encodeSnapshot(w: World): Uint8Array {
  out.restart();
  out.put(w.tick, 32);
  // The ack.
  out.put(0, 32);
  u8(w.phase | (w.night ? 128 : 0));
  u8(byte((w.clock / (w.night ? NIGHT_TICKS : DAY_TICKS)) * 255));
  u8(w.day);
  u16(Math.ceil(w.beastHp));
  u8(byte(w.food));
  u8(byte(w.walkSpeed() * 100));
  u8(byte(Math.ceil((w.haste / BEAST.hasteMax) * 255)));
  u16(Math.round((w.distance / BEAST.journey) * 65535));
  list(w.stock, short);

  u8(w.players.size);
  for (const p of w.players.values()) {
    const m = p.mover;
    u8(p.id);
    u8((p.downed ? 1 : 0) | (p.moving ? 2 : 0) | (p.invuln > 0 ? 4 : 0) | (p.absent ? 8 : 0));
    pos(m.x, 16);
    pos(m.y, 16);
    u8(m.dashT);
    u8(m.dashCd);
    u8(m.dashX + 128);
    u8(m.dashY + 128);
    u8(m.fireCd);
    u8(m.useCd);
    u8(Math.round(((p.aim + Math.PI) / (Math.PI * 2)) * 255) & 255);
    u8(byte(Math.ceil(p.hp)));
    u8(p.crop);
    u8(byte((p.revive / PLAYER.reviveTicks) * 255));
    // There will never be 16.
    out.put(p.deed, 4);
    out.put(p.deedCrop, CROP);
    u8(w.tick - p.deedAt);
  }
  for (const pl of w.plots) {
    out.put(pl.stage, STAGE);
    out.put(pl.crop, CROP);
    u8(pl.stage >= Stage.Growing ? byte((pl.t / stageTicks(pl.stage, pl.crop)) * 255) : 0);
  }
  listWithIds(w.enemies, (e) => {
    out.put(e.kind, KIND);
    out.put(e.hurt > 0 ? 1 : 0, 1);
    out.put(e.burn > 0 ? 1 : 0, 1);
    // Its place among those of its enemy.
    out.put(Object.keys(ENEMIES[e.kind].states).indexOf(e.state), STATE);
    u8(e.age);
    place(e);
    u8(byte((e.hp / e.maxHp) * 255));
  });
  listWithIds(w.projectiles, (s) => {
    out.put(s.kind, KIND);
    out.put(s.owner, OWNER);
    place(s);
    u8(byte(s.life));
  });
  listWithIds(w.pickups, (k) => {
    out.put(k.crop, CROP);
    place(k);
    u8(byte((k.life / PICKUP.life) * 255));
  });
  list(w.events, (e) => {
    out.put(e.type, KIND);
    place(e);
    u8(e.a);
    if (e.type === Ev.Hit) out.put(e.target, KIND);
  });
  return out.written();
}

export function withAck(snapshot: Uint8Array, ack: number): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(snapshot);
  new DataView(copy.buffer).setUint32(ACK_OFFSET, ack);
  return copy;
}

const lastDeed = (
  deed: number,
  deedCrop: number,
  deedAge: number,
): Pick<PlayerView, 'deed' | 'deedCrop' | 'deedAge'> => ({
  deed: deedAge < 255 ? (deed as Deed) : Deed.None,
  deedCrop: deedCrop as CropKind,
  deedAge,
});

export function decodeSnapshot(b: Uint8Array): Snapshot {
  const from = new BitReader(b);
  const take = (bits: number): number => from.take(bits);
  const u8 = (): number => take(8);
  const u16 = (): number => take(16);
  const flag = (): boolean => take(1) === 1;
  const short = (): number => {
    const n = u8();
    return n < 255 ? n : u16();
  };
  const pos = (bits: number): number => (take(bits) - 2 ** (bits - 1)) / POS;
  const listWithIds = <T>(read: (id: number) => T): Map<number, T> => {
    const all = new Map<number, T>();
    let id = 0;
    for (let n = u8(); n > 0; n--) {
      id = (id + short()) & 0xffff;
      all.set(id, read(id));
    }
    return all;
  };

  const tick = take(32),
    ack = take(32),
    head = u8();
  // Each literal reads its fields in the order it lists them, which has to be the one they were written in. The ids are
  // taken as they come: only a server with the same ones gets here, and the client checks them again.
  const s: Snapshot = {
    tick,
    ack,
    phase: head & 127,
    night: (head & 128) !== 0,
    clock: u8() / 255,
    day: u8(),
    beastHp: u16(),
    food: u8(),
    walk: u8() / 100,
    haste: (u8() / 255) * BEAST.hasteMax,
    progress: u16() / 65535,
    stock: Array.from({ length: u8() }, short),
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
      x: pos(16),
      y: pos(16),
      dashT: u8(),
      dashCd: u8(),
      dashX: u8() - 128,
      dashY: u8() - 128,
      fireCd: u8(),
      useCd: u8(),
      aim: (u8() / 255) * Math.PI * 2 - Math.PI,
      hp: u8(),
      crop: u8() as CropKind,
      revive: u8() / 255,
      ...lastDeed(take(4), take(CROP), u8()),
    });
  }
  for (let i = 0; i < PLOTS.length; i++) {
    s.plots.push({ stage: take(STAGE), crop: take(CROP) as CropKind, progress: u8() / 255 });
  }
  s.enemies = listWithIds((id) => {
    const kind = take(KIND) as EnemyKind;
    return {
      id,
      kind,
      hurt: flag(),
      burning: flag(),
      state: Object.keys(ENEMIES[kind]?.states ?? {})[take(STATE)] ?? '',
      age: u8(),
      x: pos(PLACE),
      y: pos(PLACE),
      hp: u8() / 255,
    };
  });
  s.shots = listWithIds((id) => {
    const kind = take(KIND) as ShotKind,
      owner = take(OWNER);
    return { id, kind, owner: owner === NOBODY ? NO_OWNER : owner, x: pos(PLACE), y: pos(PLACE), life: u8() };
  });
  s.pickups = listWithIds((id) => ({
    id,
    crop: take(CROP) as CropKind,
    x: pos(PLACE),
    y: pos(PLACE),
    life: u8() / 255,
  }));
  for (let n = u8(); n > 0; n--) {
    const type = take(KIND);
    s.events.push({ type, x: pos(PLACE), y: pos(PLACE), a: u8(), target: type === Ev.Hit ? take(KIND) : 0 });
  }
  return s;
}
