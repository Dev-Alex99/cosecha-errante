import { BitWriter } from './bits.ts';
import { BEAST, DAY_TICKS, NIGHT_TICKS, PICKUP, PLAYER, Stage } from './config.ts';
import { CROPS, ENEMIES, SLOW_FIRE, weepsOf, type CropKind } from './content/index.ts';
import { LAST_REIGN } from './content/enemies/last-queen.ts';
import { Leg, NO_OWNER, hasTarget } from './entities.ts';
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
import type { World } from './world.ts';

// How whoever runs the game writes a snapshot. How it is read is in snapshot.ts.

const ACK_OFFSET = 4;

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

/** More than those are seen the same. */
const MOST_UNITS = (1 << UNITS) - 1;

/** The oldest ones come first. */
function countGoing(lives: readonly number[]): number {
  let going = 0;
  while (lives[going] < PICKUP.last) going++;
  return going;
}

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
  // The night of the one that comes back is over when she has no patience left: from then on her bites grow, and it is said.
  const patient = w.leg === Leg.Return && w.overtime < LAST_REIGN.patience;
  u8(Math.min(patient ? 254 : 255, Math.round((w.clock / (w.night ? NIGHT_TICKS : DAY_TICKS)) * 255)));
  u8(w.day);
  out.put(Math.ceil(w.beastHp), 10);
  // How long it goes on crying is seen, and nobody counts it: a step every 0.4 s.
  out.put(Math.ceil((w.tearful / BEAST.tearfulMax) * 63), 6);
  u8(Math.round(w.food));
  u8(Math.round(w.walkSpeed() * 100));
  u8(Math.ceil((w.haste / BEAST.hasteMax) * 255));
  // The last step takes it past the end.
  u16(Math.min(65535, Math.round((w.distance / BEAST.journey) * 65535)));
  // Those with the last ids are usually at home, and nothing is said of them.
  list(w.stock.slice(0, w.stock.findLastIndex((units) => units > 0) + 1), short);

  u8(w.players.size);
  for (const p of w.players.values()) {
    const m = p.mover;
    u8(p.id);
    u8(
      (p.downed ? 1 : 0) |
        (p.moving ? 2 : 0) |
        (p.invuln > 0 ? 4 : 0) |
        (p.absent ? 8 : 0) |
        (p.guarded ? 16 : 0) |
        (m.run > 0 ? 32 : 0) |
        (m.loadT > 0 ? 64 : 0),
    );
    if (m.run > 0) u8(m.run);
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
    if (m.loadT === 0) continue;
    u8(m.loadT);
    out.put(m.load, CROP);
  }
  out.put(w.plots.length, PLOT_COUNT);
  for (const pl of w.plots) {
    out.put(pl.compost && isYoung(pl.stage) ? pl.stage + WITH_COMPOST : pl.stage, STAGE);
    out.put(pl.crop, CROP);
    out.put(pl.frozen ? 1 : 0, 1);
    // What woke up or was eaten leaves nothing behind, and what nobody has watered has nothing of this yet.
    if (pl.stage < Stage.Growing) continue;
    out.put(pl.patience > 1 ? 1 : 0, 1);
    out.put(pl.wild ? 1 : 0, 1);
    u8(Math.round((pl.t / stageTicks(pl.stage, pl.crop)) * 255));
  }
  listWithIds(w.enemies, (e) => {
    out.put(e.kind, KIND);
    out.put(e.hurt > 0 ? 1 : 0, 1);
    out.put(e.burn > 0 ? 1 : 0, 1);
    if (e.burn > 0) out.put(e.embers ? 1 : 0, 1);
    if (e.burn > 0 && e.embers) out.put(e.burn <= SLOW_FIRE.fades ? 1 : 0, 1);
    if (ENEMIES[e.kind].family === 'awakened') out.put(e.thorns ? 1 : 0, 1);
    // Its place among those of its enemy.
    out.put(Object.keys(ENEMIES[e.kind].states).indexOf(e.state), STATE);
    u8(Math.min(255, e.age));
    place(e);
    // Whoever still stands never says 0.
    u8(Math.ceil((e.hp / e.maxHp) * 255));
    if (ENEMIES[e.kind].family === 'boss') out.put(weepsOf(e), WEEPS);
  });
  listWithIds(w.projectiles, (s) => {
    out.put(s.kind, KIND);
    out.put(s.owner === NO_OWNER ? NOBODY : s.owner, OWNER);
    place(s, FAR_PLACE);
    u8(Math.round(s.life));
  });
  listWithIds(w.pickups, (k) => {
    out.put(k.crop, CROP);
    place(k);
    const units = Math.min(MOST_UNITS, k.lives.length);
    // No heap has none, so that says that it stays, and then how many there are goes where those about to go would.
    out.put(k.stays ? 0 : units, UNITS);
    out.put(k.stays ? units : Math.min(MOST_UNITS, countGoing(k.lives)), UNITS);
  });
  list(w.events, (e) => {
    out.put(e.type, KIND);
    place(e, FAR_PLACE);
    u8(e.a);
    if (hasTarget(e.type)) out.put(e.target, KIND);
  });
  return out.written();
}

export function withAck(snapshot: Uint8Array, ack: number): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(snapshot);
  new DataView(copy.buffer).setUint32(ACK_OFFSET, ack);
  return copy;
}
