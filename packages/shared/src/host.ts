import { MAX_PLAYERS } from './config.ts';
import type { PlayerInput } from './movement.ts';
import { encodeSnapshot, withAck } from './protocol.ts';
import { Phase, World } from './world.ts';

interface Seat {
  queue: PlayerInput[];
  ack: number;
  budget: number;
}

/** Una partida autoritativa. La usan igual el servidor y el modo solo dentro del navegador. */
export class GameHost {
  world: World;
  private readonly seats = new Map<number, Seat>();
  private readonly snapshotEvery: number;
  private readonly newSeed: () => number;

  constructor(snapshotEvery: number, newSeed: () => number = () => (Math.random() * 2 ** 32) >>> 0) {
    this.snapshotEvery = snapshotEvery;
    this.newSeed = newSeed;
    this.world = new World(newSeed());
  }

  get playerCount(): number {
    return this.seats.size;
  }

  join(): number | null {
    for (let id = 0; id < MAX_PLAYERS; id++) {
      if (this.seats.has(id)) continue;
      this.seats.set(id, { queue: [], ack: 0, budget: 0 });
      this.world.addPlayer(id);
      return id;
    }
    return null;
  }

  leave(id: number): void {
    this.seats.delete(id);
    this.world.removePlayer(id);
  }

  /** Al reconectar, el cliente vuelve a numerar sus inputs desde cero. */
  resetInputs(id: number): void {
    const seat = this.seats.get(id);
    if (seat) {
      seat.queue.length = 0;
      seat.ack = 0;
    }
  }

  start(): void {
    this.world.start();
  }

  restart(): void {
    if (this.world.phase !== Phase.Won && this.world.phase !== Phase.Lost) return;
    // El tick sigue subiendo para no romper la interpolación de los clientes.
    const tick = this.world.tick;
    this.world = new World(this.newSeed());
    this.world.tick = tick;
    for (const id of this.seats.keys()) this.world.addPlayer(id);
    this.world.start();
  }

  input(id: number, input: PlayerInput): void {
    const seat = this.seats.get(id);
    if (!seat) return;
    const last = seat.queue.length ? seat.queue[seat.queue.length - 1].seq : seat.ack;
    if (input.seq <= last || seat.queue.length >= 12) return;
    seat.queue.push(input);
  }

  /** Avanza un tick. Devuelve los snapshots por jugador cuando toca enviarlos. */
  step(): Map<number, Uint8Array<ArrayBuffer>> | null {
    for (const [id, seat] of this.seats) {
      // Un input por tick de media, con margen para ráfagas de red: enviar más rápido no acelera a nadie.
      seat.budget = Math.min(6, seat.budget + 1);
      const catchUp = seat.queue.length > 3 ? 2 : 1;
      for (let i = 0; i < catchUp && seat.budget >= 1 && seat.queue.length > 0; i++) {
        const input = seat.queue.shift()!;
        seat.budget--;
        seat.ack = input.seq;
        this.world.applyInput(id, input);
      }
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
