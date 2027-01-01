import { MAX_PLAYERS } from './config.ts';
import { Guest } from './content/index.ts';
import { isOver } from './journey.ts';
import { hatsOf, isHosted } from './village.ts';
import type { Saved } from './saved.ts';
import type { PlayerInput } from './movement.ts';
import type { GameCommand } from './protocol.ts';
import { runState, type RunState } from './run.ts';
import { encodeSnapshot, withAck } from './encode.ts';
import { canAskFor } from './seeds.ts';
import { World } from './world.ts';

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
  /** The last state of the run this player was sent, as text. Empty if their connection has not had any. */
  run: string;
}

/** What a player is sent after a tick, in this order: the snapshot is read with what the run says. */
export interface Delivery {
  /** Null if it has not changed since the last time. */
  run: RunState | null;
  snapshot: Uint8Array<ArrayBuffer>;
}

/** Una partida autoritativa. La usan igual el servidor y el modo solo dentro del navegador. */
export class GameHost {
  world: World;
  private readonly seats = new Map<number, Seat>();
  protected readonly snapshotEvery: number;
  private readonly newSeed: () => number;
  /** Steps without anybody playing. Only paces the snapshots, so it is no part of the game. */
  private waited = 0;

  /** `saved`: what the group left another day. A journey that waits at the village has not started again until somebody asks. */
  constructor(snapshotEvery: number, newSeed: () => number, saved: Saved | null = null) {
    this.snapshotEvery = snapshotEvery;
    this.newSeed = newSeed;
    this.world = this.newWorld(saved?.journey?.seed ?? newSeed(), 0);
    if (!saved) return;
    this.world.setVillage(saved.village);
    if (saved.journey) this.world.setJourney(saved.journey);
  }

  /** The one of a game that starts, at that tick. */
  protected newWorld(seed: number, tick: number): World {
    const world = new World(seed);
    world.tick = tick;
    return world;
  }

  get playerCount(): number {
    return this.seats.size;
  }

  /**
   * In the seat they would like, if nobody has it: what they left in this journey is there. Otherwise, in one that is
   * nobody's, and only if there is none, in that of whoever left first. Null if there is none free.
   */
  join(wish = -1): number | null {
    const free = [...Array(MAX_PLAYERS).keys()].filter((id) => !this.seats.has(id)),
      left = this.world.travellers().flatMap(({ id }) => (free.includes(id) ? id : [])),
      id = free.includes(wish) ? wish : (free.find((one) => !left.includes(one)) ?? left[0]);
    if (id === undefined) return null;
    this.seats.set(id, { queue: [], ack: 0, budget: 0, low: QUEUE_MAX, slack: 0, run: '' });
    this.world.addPlayer(id);
    return id;
  }

  leave(id: number): void {
    this.seats.delete(id);
    this.world.removePlayer(id);
  }

  /** For a player who loses the connection but keeps the seat, and for when they are back. */
  setAbsent(id: number, absent: boolean): void {
    if (this.world.players.get(id)?.absent !== absent) this.world.setAbsent(id, absent);
  }

  /** The client of a new connection knows nothing of the run, and numbers its inputs from zero again. */
  reconnect(id: number): void {
    const seat = this.seats.get(id);
    if (seat) {
      seat.queue.length = 0;
      seat.ack = 0;
      seat.slack = 0;
      seat.run = '';
    }
  }

  /** Whoever has had a seat for the longest: who opened the room, until they leave it. */
  private get leader(): number {
    const [first = 0] = this.seats.keys();
    return first;
  }

  /** The only way in for what a player asks, already read by `parseCommand`. What changes the world, it records. */
  command(id: number, command: GameCommand): void {
    switch (command.t) {
      case 'start':
        this.world.start();
        break;
      case 'restart':
        if (!isOver(this.world)) break;
        this.renew();
        this.world.start();
        break;
      case 'anew':
        if (id === this.leader && this.world.isResumed()) this.renew();
        break;
      case 'difficulty':
        if (id === this.leader) this.world.setDifficulty(command.difficulty);
        break;
      case 'seeds':
        if (id === this.leader && canAskFor(command.seeds, this.world.village)) this.world.setSeeds(command.seeds);
        break;
      case 'guest':
        if (isHosted(command.guest, this.world.village)) this.world.setGuest(id, command.guest);
        break;
      case 'hat':
        if (command.hat === null || hatsOf(this.world.village).includes(command.hat))
          this.world.setHat(id, command.hat);
        break;
      case 'upgrade':
        this.world.takeUpgrade(id, command.upgrade);
        break;
      case 'boon':
        this.world.vote(id, command.boon);
        break;
      case 'road':
        this.world.pointTo(id, command.road);
        break;
      case 'ready':
        this.world.setReady(id, command.ready);
        break;
      default:
        command satisfies never;
    }
  }

  /** Another journey of the same group, which has not started. */
  private renew(): void {
    // El tick sigue subiendo para no romper la interpolación de los clientes.
    const { tick, players, difficulty, route, seeds, village } = this.world;
    this.world = this.newWorld(this.newSeed(), tick);
    this.world.setDifficulty(difficulty);
    this.world.setRoute(route);
    this.world.setSeeds(seeds);
    // What was rebuilt stays, also after losing.
    this.world.setVillage(village);
    for (const id of this.seats.keys()) {
      this.world.addPlayer(id);
      this.world.setGuest(id, players.get(id)?.guest ?? Guest.Usual);
      this.world.setHat(id, players.get(id)?.hat ?? null);
      this.world.setAbsent(id, players.get(id)?.absent ?? false);
    }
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

  /** Avanza un tick. Devuelve lo que hay que enviar a cada jugador, cuando toca. */
  step(): Map<number, Delivery> | null {
    // Time stops above the world, which is not called at all: a recording of the game has no trace of the wait.
    if (this.world.activePlayers() === 0) return ++this.waited % this.snapshotEvery === 0 ? this.repeat() : null;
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

    const out = this.address(encodeSnapshot(this.world));
    this.world.events.length = 0;
    return out;
  }

  /** The same moment again, for those who are connected without playing: to them, silence means a lost network. */
  private repeat(): Map<number, Delivery> {
    const { events } = this.world;
    // They stay for the next real snapshot. Sent every time, they would be seen and heard every time.
    this.world.events = [];
    const out = this.address(encodeSnapshot(this.world));
    this.world.events = events;
    return out;
  }

  private address(base: Uint8Array): Map<number, Delivery> {
    const run = runState(this.world, this.leader);
    // Compared whole, so that whoever changes something of the run has nothing to remember.
    const text = JSON.stringify(run);
    const out = new Map<number, Delivery>();
    for (const [id, seat] of this.seats) {
      out.set(id, { run: seat.run === text ? null : run, snapshot: withAck(base, seat.ack) });
      seat.run = text;
    }
    return out;
  }
}
