import { MAX_PLAYERS } from './config.ts';
import { Phase } from './entities.ts';
import type { PlayerInput } from './movement.ts';
import { encodeSnapshot, withAck } from './protocol.ts';
import { RecordedWorld, type Recording } from './recording.ts';
import type { World } from './world.ts';

/** Longest queue, and most idle ticks a player can make up for later: a cut of 0.4 s. */
const QUEUE_MAX = 12;
/** Longer than this, the queue is a burst after a cut, not network jitter: catch up at once. */
const QUEUE_BURST = 5;
/** Ticks watched before calling part of the queue slack. A shorter window mistakes jitter for slack. */
const SLACK_WINDOW = 30;
/** Inputs per tick each player earns. The excess over 1 absorbs client clocks up to 0.5% fast. */
const INPUTS_PER_TICK = 1.005;

interface Seat {
  queue: PlayerInput[];
  ack: number;
  /** Inputs this player may still apply. Idle ticks add up here, so nobody outruns the clock. */
  budget: number;
  /** Shortest queue seen in the current window. */
  low: number;
  /** Queued inputs that only add delay: the queue never needed them during the last window. */
  slack: number;
}

/** Una partida autoritativa. La usan igual el servidor y el modo solo dentro del navegador. */
export class GameHost {
  world: World;
  private readonly seats = new Map<number, Seat>();
  private readonly snapshotEvery: number;
  private readonly newSeed: () => number;

  constructor(snapshotEvery: number, newSeed: () => number) {
    this.snapshotEvery = snapshotEvery;
    this.newSeed = newSeed;
    this.world = new RecordedWorld(newSeed(), 0, snapshotEvery);
  }

  get playerCount(): number {
    return this.seats.size;
  }

  /** The current game, from its lobby or its restart. Null if a tool put another world in place of the recorded one. */
  get recording(): Recording | null {
    return this.world instanceof RecordedWorld ? this.world.recording : null;
  }

  join(): number | null {
    for (let id = 0; id < MAX_PLAYERS; id++) {
      if (this.seats.has(id)) continue;
      this.seats.set(id, { queue: [], ack: 0, budget: 0, low: QUEUE_MAX, slack: 0 });
      this.world.addPlayer(id);
      return id;
    }
    return null;
  }

  leave(id: number): void {
    this.seats.delete(id);
    this.world.removePlayer(id);
  }

  /** For a player who loses the connection but keeps the seat, and for when they are back. */
  setAbsent(id: number, absent: boolean): void {
    this.world.setAbsent(id, absent);
  }

  /** Al reconectar, el cliente vuelve a numerar sus inputs desde cero. */
  resetInputs(id: number): void {
    const seat = this.seats.get(id);
    if (seat) {
      seat.queue.length = 0;
      seat.ack = 0;
      seat.slack = 0;
    }
  }

  start(): void {
    this.world.start();
  }

  restart(): void {
    if (this.world.phase !== Phase.Won && this.world.phase !== Phase.Lost) return;
    // El tick sigue subiendo para no romper la interpolación de los clientes.
    const { tick, players } = this.world;
    this.world = new RecordedWorld(this.newSeed(), tick, this.snapshotEvery);
    for (const id of this.seats.keys()) {
      this.world.addPlayer(id);
      this.world.setAbsent(id, players.get(id)?.absent ?? false);
    }
    this.world.start();
  }

  input(id: number, input: PlayerInput): void {
    const seat = this.seats.get(id);
    if (!seat) return;
    const last = seat.queue.length ? seat.queue[seat.queue.length - 1].seq : seat.ack;
    if (input.seq <= last || seat.queue.length >= QUEUE_MAX) return;
    seat.queue.push(input);
  }

  private applyNext(id: number, seat: Seat): boolean {
    if (seat.budget < 1) return false;
    const input = seat.queue.shift();
    if (!input) return false;
    seat.budget--;
    seat.ack = input.seq;
    this.world.applyInput(id, input);
    return true;
  }

  /** Avanza un tick. Devuelve los snapshots por jugador cuando toca enviarlos. */
  step(): Map<number, Uint8Array<ArrayBuffer>> | null {
    for (const [id, seat] of this.seats) {
      seat.budget = Math.min(QUEUE_MAX, seat.budget + INPUTS_PER_TICK);
      seat.low = Math.min(seat.low, seat.queue.length);
      if (this.world.tick % SLACK_WINDOW === 0) {
        // One queued input is the one this tick applies. Any other that was always there is slack.
        seat.slack = Math.max(0, seat.low - 1);
        seat.low = QUEUE_MAX;
      }
      const burst = seat.queue.length > QUEUE_BURST;
      this.applyNext(id, seat);
      if ((burst || seat.slack > 0) && this.applyNext(id, seat)) seat.slack = Math.max(0, seat.slack - 1);
    }
    this.world.step();
    if (this.world.tick % this.snapshotEvery !== 0) return null;

    const base = encodeSnapshot(this.world);
    this.world.events.length = 0;
    const out = new Map<number, Uint8Array<ArrayBuffer>>();
    for (const [id, seat] of this.seats) out.set(id, withAck(base, seat.ack));
    return out;
  }
}
