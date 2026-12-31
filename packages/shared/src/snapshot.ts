import { BitReader, BitWriter } from './bits.ts';
import { BEAST, DAY_TICKS, NIGHT_TICKS, PICKUP, PLAYER, Stage } from './config.ts';
import { CROPS, ENEMIES, type CropKind, type EnemyKind, type ShotKind } from './content/index.ts';
import { Deed, Ev, NO_OWNER, type GameEvent, type Leg } from './entities.ts';
import type { Mover } from './movement.ts';
import type { World } from './world.ts';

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
  /** It will stay restless for longer: whoever watered it has the upgrade. */
  patient: boolean;
  /** It grows faster. Once it is ripe, nothing is left of it. */
  compost: boolean;
  /** Under the ice, as it was. */
  frozen: boolean;
}

/** Todo lo que se ve en un momento. Cada uno es completo: no hay deltas que se puedan desincronizar. */
export interface Snapshot {
  tick: number;
  ack: number;
  phase: number;
  leg: Leg;
  night: boolean;
  clock: number;
  day: number;
  beastHp: number;
  food: number;
  content: boolean;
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

const POS = 16; // 1/16 de píxel
const ACK_OFFSET = 4;

/**
 * Bits of each thing. What does not fit stays at the edge of its own field and is counted. A place is up to 512 pixels
 * from the centre, and that of a shot up to 1024, because it goes on out of the shell: today it gets to 540. That of a
 * player has 16 bits.
 */
const KIND = 5;
const STATE = 5;
const CROP = 4;
const STAGE = 3;
/** How many plots there are. */
const PLOT_COUNT = 5;
const PLACE = 14;
const SHOT_PLACE = 15;
const OWNER = 3;
/** The owner of the shots that are not from any player. */
const NOBODY = (1 << OWNER) - 1;

const out = new BitWriter(16384);
/** Numbers that did not fit in any snapshot until now. In a game there must be none. */
export const clippedNumbers = (): number => out.clipped;
const u8 = (n: number): void => out.put(n, 8);
const u16 = (n: number): void => out.put(n, 16);
const u32 = (n: number): void => {
  u16(n >>> 16);
  u16(n & 0xffff);
};
/** One byte if it is less than 255, and three otherwise. */
const short = (n: number): void => {
  u8(Math.min(255, n));
  if (n >= 255) u16(n);
};
/** From the middle of its range. */
const pos = (n: number, bits: number): void => out.put(Math.round(n * POS) + (1 << (bits - 1)), bits);
const place = ({ x, y }: { x: number; y: number }, bits = PLACE): void => {
  pos(x, bits);
  pos(y, bits);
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

/** The stages of a plant with compost go after those of `Stage`: there was room, and a bit for each plot is not worth it. */
const WITH_COMPOST = 4;
const isYoung = (stage: number): boolean => stage === Stage.Dry || stage === Stage.Growing;

const stageTicks = (stage: number, crop: CropKind): number => {
  const { grow, ripe, restless } = CROPS[crop];
  return stage === Stage.Growing ? grow : stage === Stage.Ripe ? ripe : restless;
};

/** Serializa el mundo una sola vez; `withAck` hace la copia personal de cada jugador. */
export function encodeSnapshot(w: World): Uint8Array {
  out.restart();
  u32(w.tick);
  // The ack.
  u32(0);
  out.put(w.night ? 1 : 0, 1);
  out.put(w.content ? 1 : 0, 1);
  out.put(w.leg, 3);
  out.put(w.phase, 3);
  u8(Math.round((w.clock / (w.night ? NIGHT_TICKS : DAY_TICKS)) * 255));
  u8(w.day);
  u16(Math.ceil(w.beastHp));
  u8(Math.round(w.food));
  u8(Math.round(w.walkSpeed() * 100));
  u8(Math.ceil((w.haste / BEAST.hasteMax) * 255));
  // The last step takes it past the end.
  u16(Math.min(65535, Math.round((w.distance / BEAST.journey) * 65535)));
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
    u8(Math.ceil(p.hp));
    u8(p.crop);
    u8(Math.round((p.revive / PLAYER.reviveTicks) * 255));
    // There will never be 16.
    out.put(p.deed, 4);
    out.put(p.deedCrop, CROP);
    u8(Math.min(255, w.tick - p.deedAt));
  }
  out.put(w.plots.length, PLOT_COUNT);
  for (const pl of w.plots) {
    out.put(pl.compost && isYoung(pl.stage) ? pl.stage + WITH_COMPOST : pl.stage, STAGE);
    out.put(pl.crop, CROP);
    out.put(pl.frozen ? 1 : 0, 1);
    // What woke up or was eaten leaves nothing behind.
    out.put(pl.stage >= Stage.Growing && pl.patience > 1 ? 1 : 0, 1);
    u8(pl.stage >= Stage.Growing ? Math.round((pl.t / stageTicks(pl.stage, pl.crop)) * 255) : 0);
  }
  listWithIds(w.enemies, (e) => {
    out.put(e.kind, KIND);
    out.put(e.hurt > 0 ? 1 : 0, 1);
    out.put(e.burn > 0 ? 1 : 0, 1);
    // Its place among those of its enemy.
    out.put(Object.keys(ENEMIES[e.kind].states).indexOf(e.state), STATE);
    u8(Math.min(255, e.age));
    place(e);
    // Whoever still stands never says 0.
    u8(Math.ceil((e.hp / e.maxHp) * 255));
  });
  listWithIds(w.projectiles, (s) => {
    out.put(s.kind, KIND);
    out.put(s.owner === NO_OWNER ? NOBODY : s.owner, OWNER);
    place(s, SHOT_PLACE);
    u8(Math.round(s.life));
  });
  listWithIds(w.pickups, (k) => {
    out.put(k.crop, CROP);
    place(k);
    u8(Math.round((k.life / PICKUP.life) * 255));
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
  const u32 = (): number => u16() * 0x10000 + u16();
  const flag = (): boolean => take(1) === 1;
  const short = (): number => {
    const n = u8();
    return n < 255 ? n : u16();
  };
  const pos = (bits: number): number => (take(bits) - (1 << (bits - 1))) / POS;
  const listWithIds = <T>(read: (id: number) => T): Map<number, T> => {
    const all = new Map<number, T>();
    let id = 0;
    for (let n = u8(); n > 0; n--) {
      id = (id + short()) & 0xffff;
      all.set(id, read(id));
    }
    return all;
  };

  const tick = u32(),
    ack = u32();
  // Each literal reads its fields in the order it lists them, which has to be the one they were written in. The ids are
  // taken as they come: only a server with the same ones gets here, and the client checks them again.
  const s: Snapshot = {
    tick,
    ack,
    night: flag(),
    content: flag(),
    leg: take(3) as Leg,
    phase: take(3),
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
  for (let n = take(PLOT_COUNT); n > 0; n--) {
    const [written, crop, frozen, patient] = [take(STAGE), take(CROP) as CropKind, flag(), flag()];
    const compost = written > Stage.Restless;
    s.plots.push({
      stage: compost ? written - WITH_COMPOST : written,
      crop,
      frozen,
      patient,
      compost,
      progress: u8() / 255,
    });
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
    return { id, kind, owner: owner === NOBODY ? NO_OWNER : owner, x: pos(SHOT_PLACE), y: pos(SHOT_PLACE), life: u8() };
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
