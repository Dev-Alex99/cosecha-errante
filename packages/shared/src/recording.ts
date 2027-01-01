import type { Difficulty, Route } from './config.ts';
import type { BiomeId, BoonId, FeatId, GuestId, UpgradeId } from './content/index.ts';
import type { PlayerInput } from './movement.ts';
import { Phase } from './entities.ts';
import { GameHost } from './host.ts';
import { encodeSnapshot } from './encode.ts';
import { decodeSnapshot, type Snapshot } from './snapshot.ts';
import type { Journey } from './saved.ts';
import { seedBits, seedsOf, type Seeds } from './seeds.ts';
import type { Village } from './village.ts';
import { World } from './world.ts';

/** Goes up when `calls` or the meaning of a field changes, so that nobody replays a file as something it is not. */
export const RECORDING_FORMAT = 1;
/** Bytes a game may use: 30 minutes of the worst case, four players who change every input. A game lasts some 20. */
export const RECORDING_LIMIT = 2 ** 21;

/** A game from its seed: everything that changed the world from outside. It has no names, only seat numbers. */
export interface Recording {
  format: number;
  seed: number;
  /** What the group had already rebuilt, if it had anything. */
  village?: Village;
  /** The one that waited at the village, if it did not start from the beginning. */
  journey?: Journey;
  /** Tick the game started at. It is not 0 after a restart. */
  tick: number;
  snapshotEvery: number;
  /** False when it reached RECORDING_LIMIT: the end of the game is missing. */
  complete: boolean;
  /** Each call to the world, in order. See RecordedWorld. */
  calls: Uint8Array;
}

/**
 * What changes the world from outside, apart from the inputs. To record another method of World, add it here, at the
 * end because the position is what the file keeps, and override it in RecordedWorld. One that takes a yes or no is two; one that
 * takes a number up to 255 also goes in WITH_VALUE.
 */
/** In that byte, for whoever takes theirs off. */
const NO_HAT = 255;
const CALLS = {
  step: (w) => w.step(),
  addPlayer: (w, seat) => w.addPlayer(seat),
  removePlayer: (w, seat) => w.removePlayer(seat),
  start: (w) => w.start(),
  goAbsent: (w, seat) => w.setAbsent(seat, true),
  comeBack: (w, seat) => w.setAbsent(seat, false),
  // The world checks it, as it does with the one that comes from a client.
  takeUpgrade: (w, seat, value) => w.takeUpgrade(seat, value as UpgradeId),
  setDifficulty: (w, _seat, value) => w.setDifficulty(value as Difficulty),
  setRoute: (w, _seat, value) => w.setRoute(value as Route),
  vote: (w, seat, value) => w.vote(seat, value as BoonId),
  isReady: (w, seat) => w.setReady(seat, true),
  waits: (w, seat) => w.setReady(seat, false),
  pointTo: (w, seat, value) => w.pointTo(seat, value as BiomeId),
  setSeeds: (w, _seat, value) => w.setSeeds(seedsOf(value)),
  setGuest: (w, seat, value) => w.setGuest(seat, value as GuestId),
  setHat: (w, seat, value) => w.setHat(seat, value === NO_HAT ? null : (value as FeatId)),
} satisfies Record<string, (w: World, seat: number, value: number) => unknown>;
type Call = keyof typeof CALLS;
const CALL_NAMES = Object.keys(CALLS) as Call[];
/** Their number follows the call, in a byte of its own. */
const WITH_VALUE: ReadonlySet<Call> = new Set([
  'takeUpgrade',
  'setDifficulty',
  'setRoute',
  'vote',
  'pointTo',
  'setSeeds',
  'setGuest',
  'setHat',
]);

/**
 * One byte per call: the seat in the 3 low bits and the call in the next 4. An input sets the high bit instead, and
 * those 4 bits say which of its parts follow because they changed since the last input of that seat.
 */
const SEAT = 7;
const INPUT = 128;
const MOVE = 8;
/** The aim, as one byte per axis with the difference, or as two bytes per axis with the new value. */
const AIM_BY = 16;
const AIM_TO = 32;
const ACT = 64;

type Held = Omit<PlayerInput, 'seq'>;
const NOTHING: Held = { mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 };
const fitsByte = (n: number): boolean => n >= -128 && n <= 127;

/** The game goes on with what it is given, and what is written down stays as it was. */
const copyOf = (journey: Journey): Journey => JSON.parse(JSON.stringify(journey)) as Journey;

/** The world of a game, which also writes down each call that changes it. Inputs must be as the network sends them. */
export class RecordedWorld extends World {
  private readonly firstTick: number;
  private readonly snapshotEvery: number;
  private bytes = new DataView(new ArrayBuffer(1024));
  private used = 0;
  private complete = true;
  private readonly held = new Map<number, Held>();
  /** Too long for a call, and known before the first one. */
  private readonly inherited: Pick<Recording, 'village' | 'journey'> = {};

  constructor(seed: number, tick: number, snapshotEvery: number) {
    super(seed);
    this.tick = tick;
    this.firstTick = tick;
    this.snapshotEvery = snapshotEvery;
  }

  get recording(): Recording {
    const { seed, firstTick, snapshotEvery, complete, inherited } = this;
    const calls = new Uint8Array(this.bytes.buffer, 0, this.used).slice();
    return { format: RECORDING_FORMAT, seed, tick: firstTick, snapshotEvery, complete, calls, ...inherited };
  }

  // Each call is written before it runs, so that the one that throws is in the recording too.

  override addPlayer(id: number): ReturnType<World['addPlayer']> {
    this.write('addPlayer', id);
    return super.addPlayer(id);
  }

  override removePlayer(id: number): void {
    this.write('removePlayer', id);
    super.removePlayer(id);
  }

  override setDifficulty(difficulty: Difficulty): void {
    this.write('setDifficulty', 0, difficulty);
    super.setDifficulty(difficulty);
  }

  override setRoute(route: Route): void {
    this.write('setRoute', 0, route);
    super.setRoute(route);
  }

  override setSeeds(seeds: Seeds): void {
    this.write('setSeeds', 0, seedBits(seeds));
    super.setSeeds(seeds);
  }

  override setGuest(id: number, guest: GuestId): void {
    this.write('setGuest', id, guest);
    super.setGuest(id, guest);
  }

  override setHat(id: number, hat: FeatId | null): void {
    this.write('setHat', id, hat ?? NO_HAT);
    super.setHat(id, hat);
  }

  override setVillage(village: Village): void {
    if (this.phase === Phase.Lobby) this.inherited.village = village;
    super.setVillage(village);
  }

  override setJourney(journey: Journey): void {
    if (this.phase === Phase.Lobby) this.inherited.journey = copyOf(journey);
    super.setJourney(journey);
  }

  override setReady(id: number, ready: boolean): void {
    this.write(ready ? 'isReady' : 'waits', id);
    super.setReady(id, ready);
  }

  override start(): void {
    this.write('start');
    super.start();
  }

  override setAbsent(id: number, absent: boolean): void {
    this.write(absent ? 'goAbsent' : 'comeBack', id);
    super.setAbsent(id, absent);
  }

  override takeUpgrade(id: number, upgrade: UpgradeId): void {
    this.write('takeUpgrade', id, upgrade);
    super.takeUpgrade(id, upgrade);
  }

  override vote(id: number, boon: BoonId): void {
    this.write('vote', id, boon);
    super.vote(id, boon);
  }

  override pointTo(id: number, road: BiomeId): void {
    this.write('pointTo', id, road);
    super.pointTo(id, road);
  }

  override step(): void {
    this.write('step');
    super.step();
  }

  override applyInput(id: number, input: PlayerInput): void {
    this.writeInput(id, input);
    super.applyInput(id, input);
  }

  private write(call: Call, seat = 0, value = 0): void {
    if (!this.reserve(2)) return;
    this.bytes.setUint8(this.used++, (CALL_NAMES.indexOf(call) << 3) | seat);
    if (WITH_VALUE.has(call)) this.bytes.setUint8(this.used++, value);
  }

  private writeInput(seat: number, { mx, my, ax, ay, buttons, crop }: PlayerInput): void {
    // The longest input. Asking for it every time keeps the recording from ending halfway through one.
    if (!this.reserve(9)) return;
    const last = this.held.get(seat) ?? NOTHING;
    const head = this.used++;
    const byX = ax - last.ax,
      byY = ay - last.ay;
    let parts = 0;
    if (mx !== last.mx || my !== last.my) {
      parts |= MOVE;
      this.bytes.setInt8(this.used++, mx);
      this.bytes.setInt8(this.used++, my);
    }
    if (byX !== 0 || byY !== 0) {
      if (fitsByte(byX) && fitsByte(byY)) {
        parts |= AIM_BY;
        this.bytes.setInt8(this.used++, byX);
        this.bytes.setInt8(this.used++, byY);
      } else {
        parts |= AIM_TO;
        this.bytes.setInt16(this.used, ax);
        this.bytes.setInt16(this.used + 2, ay);
        this.used += 4;
      }
    }
    if (buttons !== last.buttons || crop !== last.crop) {
      parts |= ACT;
      this.bytes.setUint8(this.used++, buttons);
      this.bytes.setUint8(this.used++, crop);
    }
    this.bytes.setUint8(head, INPUT | parts | seat);
    this.held.set(seat, { mx, my, ax, ay, buttons, crop });
  }

  /** Makes room for that many bytes. Past the limit it records nothing more: a game with a hole does not replay. */
  private reserve(count: number): boolean {
    if (!this.complete) return false;
    if (this.used + count <= this.bytes.byteLength) return true;
    if (this.used + count > RECORDING_LIMIT) {
      this.complete = false;
      return false;
    }
    const bigger = new Uint8Array(Math.min(RECORDING_LIMIT, this.bytes.byteLength * 2));
    bigger.set(new Uint8Array(this.bytes.buffer));
    this.bytes = new DataView(bigger.buffer);
    return true;
  }
}

/** Plays a recording again, one tick at a time, with this version of the game. */
export class Replay {
  readonly world: World;
  /** What a client reads after the last tick, or null if nothing was sent. */
  snapshot: Snapshot | null = null;
  private readonly bytes: DataView;
  private readonly snapshotEvery: number;
  private at = 0;
  private readonly held = new Map<number, Held>();

  constructor({ format, seed, village, journey, tick, snapshotEvery, calls }: Recording) {
    if (format !== RECORDING_FORMAT)
      throw new Error(`the recording has format ${format}, and this version reads format ${RECORDING_FORMAT}`);
    this.world = new World(seed);
    this.world.tick = tick;
    if (village) this.world.setVillage(village);
    if (journey) this.world.setJourney(copyOf(journey));
    this.snapshotEvery = snapshotEvery;
    this.bytes = new DataView(calls.buffer, calls.byteOffset, calls.byteLength);
  }

  /** Runs up to the end of the next tick, or returns false at the end. Throws what the game threw. */
  next(): boolean {
    const w = this.world;
    // The host encodes and clears the events right after the tick. Clearing them here lets the caller see them.
    if (w.tick % this.snapshotEvery === 0) w.events.length = 0;
    while (this.at < this.bytes.byteLength) {
      const head = this.bytes.getUint8(this.at++);
      const seat = head & SEAT;
      if (head & INPUT) {
        w.applyInput(seat, this.readInput(seat, head));
        continue;
      }
      const call = CALL_NAMES.at(head >> 3);
      if (!call || (WITH_VALUE.has(call) && this.at === this.bytes.byteLength))
        throw new Error(`the recording is damaged: byte ${this.at - 1} is not a whole call`);
      CALLS[call](w, seat, WITH_VALUE.has(call) ? this.bytes.getUint8(this.at++) : 0);
      if (call !== 'step') continue;
      this.snapshot = w.tick % this.snapshotEvery === 0 ? decodeSnapshot(encodeSnapshot(w)) : null;
      return true;
    }
    return false;
  }

  private readInput(seat: number, parts: number): PlayerInput {
    const { bytes } = this;
    const input = { ...(this.held.get(seat) ?? NOTHING) };
    if (parts & MOVE) {
      input.mx = bytes.getInt8(this.at++);
      input.my = bytes.getInt8(this.at++);
    }
    if (parts & AIM_BY) {
      input.ax += bytes.getInt8(this.at++);
      input.ay += bytes.getInt8(this.at++);
    } else if (parts & AIM_TO) {
      input.ax = bytes.getInt16(this.at);
      input.ay = bytes.getInt16(this.at + 2);
      this.at += 4;
    }
    if (parts & ACT) {
      input.buttons = bytes.getUint8(this.at++);
      input.crop = bytes.getUint8(this.at++);
    }
    this.held.set(seat, input);
    // The world does not look at the number of an input: it only serves the queue of the host.
    return { seq: 0, ...input };
  }
}

/** That of the server: each of its games can be played again. The page does not record, and does not download this. */
export class RecordedHost extends GameHost {
  protected override newWorld(seed: number, tick: number): World {
    return new RecordedWorld(seed, tick, this.snapshotEvery);
  }

  /** The current game, from its lobby or its restart. Null if a tool put another world in place of the recorded one. */
  get recording(): Recording | null {
    return this.world instanceof RecordedWorld ? this.world.recording : null;
  }
}
