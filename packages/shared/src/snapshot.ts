import { BitReader } from './bits.ts';
import { BEAST, Stage } from './config.ts';
import { ENEMIES, Weeps, type CropKind, type EnemyKind, type ShotKind } from './content/index.ts';
import { Deed, NO_OWNER, hasTarget, type GameEvent, type Leg } from './entities.ts';
import { isVigil } from './journey.ts';
import type { Mover } from './movement.ts';
import { storeOf } from './seeds.ts';
import { isSung } from './song.ts';
import {
  CROP,
  FAR_PLACE,
  KIND,
  NOBODY,
  OWNER,
  PLACE,
  PLOT_COUNT,
  POS,
  STAGE,
  STATE,
  UNITS,
  WEEPS,
  WITH_COMPOST,
} from './wire.ts';

export interface PlayerView extends Mover {
  id: number;
  aim: number;
  hp: number;
  crop: CropKind;
  downed: boolean;
  moving: boolean;
  invuln: boolean;
  absent: boolean;
  guarded: boolean;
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
  /** Slowly: see `Enemy.embers`. */
  embers: boolean;
  /** And it is about to go out. */
  fades: boolean;
  /** Only of a boss. The others cry if there are tears where they are. */
  weeps: Weeps;
  /** It was wild: see `Enemy.thorns`. */
  thorns: boolean;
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
  /** How many there are, up to 31, and how many of them are about to go. */
  units: number;
  going: number;
  /** What a boss left: none of it goes until the beast leaves the village. */
  stays: boolean;
}
export interface PlotView {
  stage: number;
  crop: CropKind;
  progress: number;
  /** It will stay restless for longer: whoever watered it has the upgrade. */
  patient: boolean;
  /** Watered by whoever makes them grow wild. */
  wild: boolean;
  /** It grows faster. Once it is ripe, nothing is left of it. */
  compost: boolean;
  /** Under the ice, as it was. */
  frozen: boolean;
  /** Ripe, and it waits as it is: the beast watches over it while nobody is at home, or somebody sings to it. */
  waits: boolean;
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
  tearful: number;
  progress: number;
  stock: number[];
  players: PlayerView[];
  plots: PlotView[];
  enemies: Map<number, EnemyView>;
  shots: Map<number, ShotView>;
  pickups: Map<number, PickupView>;
  events: GameEvent[];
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
    beastHp: take(10),
    tearful: (take(6) / 63) * BEAST.tearfulMax,
    food: u8(),
    walk: u8() / 100,
    haste: (u8() / 255) * BEAST.hasteMax,
    progress: u16() / 65535,
    stock: storeOf(...Array.from({ length: u8() }, short)),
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
      guarded: (f & 16) !== 0,
      run: (f & 32) !== 0 ? u8() : 0,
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
      loadT: f & 64 ? u8() : 0,
      load: f & 64 ? (take(CROP) as CropKind) : 0,
    });
  }
  const vigil = isVigil(s.leg, s.players),
    singers = s.players.filter(({ deed }) => deed === Deed.Sing);
  for (let n = take(PLOT_COUNT); n > 0; n--) {
    const [written, crop, frozen] = [take(STAGE), take(CROP) as CropKind, flag()];
    const compost = written > Stage.Restless,
      stage = compost ? written - WITH_COMPOST : written,
      grows = stage >= Stage.Growing;
    s.plots.push({
      stage,
      crop,
      frozen,
      patient: grows && flag(),
      wild: grows && flag(),
      compost,
      waits: stage >= Stage.Ripe && (vigil || isSung(singers, s.plots.length)),
      progress: grows ? u8() / 255 : 0,
    });
  }
  s.enemies = listWithIds((id) => {
    const kind = take(KIND) as EnemyKind,
      hurt = flag(),
      burning = flag(),
      embers = burning && flag();
    return {
      id,
      kind,
      hurt,
      burning,
      embers,
      fades: embers && flag(),
      thorns: ENEMIES[kind]?.family === 'awakened' && flag(),
      state: Object.keys(ENEMIES[kind]?.states ?? {})[take(STATE)] ?? '',
      age: u8(),
      x: pos(PLACE),
      y: pos(PLACE),
      hp: u8() / 255,
      weeps: (ENEMIES[kind]?.family === 'boss' ? take(WEEPS) : Weeps.No) as Weeps,
    };
  });
  s.shots = listWithIds((id) => {
    const kind = take(KIND) as ShotKind,
      owner = take(OWNER);
    return { id, kind, owner: owner === NOBODY ? NO_OWNER : owner, x: pos(FAR_PLACE), y: pos(FAR_PLACE), life: u8() };
  });
  s.pickups = listWithIds((id) => {
    const crop = take(CROP) as CropKind,
      x = pos(PLACE),
      y = pos(PLACE),
      units = take(UNITS),
      going = take(UNITS),
      stays = units === 0;
    return { id, crop, x, y, units: stays ? going : units, going: stays ? 0 : going, stays };
  });
  for (let n = u8(); n > 0; n--) {
    const type = take(KIND);
    s.events.push({
      type,
      x: pos(FAR_PLACE),
      y: pos(FAR_PLACE),
      a: u8(),
      target: hasTarget(type) ? take(KIND) : 0,
    });
  }
  return s;
}
