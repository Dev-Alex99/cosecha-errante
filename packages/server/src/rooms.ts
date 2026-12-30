import { randomBytes, randomInt } from 'node:crypto';
import {
  RecordedHost,
  Phase,
  SEAT_GRACE_MS,
  TICK_RATE,
  decodeInput,
  isGameCommand,
  parseCommand,
  type ErrorReason,
  type ServerMessage,
} from '@ce/shared';
import type { Client } from './connection.ts';
import { ENTRIES, MAX_ROOMS_PER_ADDRESS, MESSAGES, RateLimit, WRONG_CODES } from './limits.ts';
import type { Log } from './log.ts';
import type { SaveRecording } from './recordings.ts';

interface Member {
  id: number;
  name: string;
  token: string;
  client: Client | null;
  offlineSince: number;
  /** Last input, or when they took the seat. */
  heardAt: number;
}

const SNAPSHOT_EVERY = 2;
/**
 * The client sends an input every tick. Without any, the network is mute or the tab is hidden: in both cases nobody is
 * moving that body. The connection stays open, and the next input brings the player back.
 */
export const ABSENT_AFTER_MS = 3000;
const MAX_ROOMS = 200;
/** What a room that never started waits for someone to come back, as when whoever opened it reloads the page. */
export const EMPTY_LOBBY_MS = 15_000;
/** While draining, what a room may be without anybody playing: before the start, on the results or with every tab hidden. */
export const DRAIN_IDLE_MS = 120_000;
// Sin 0/O ni 1/I: el código se dicta por voz.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class Room {
  readonly code: string;
  /** Address of whoever created it. */
  readonly openedFrom: string;
  readonly host = new RecordedHost(SNAPSHOT_EVERY, () => randomInt(2 ** 32));
  readonly members = new Map<number, Member>();
  /** The last time somebody was playing, or when the room was opened. */
  playedAt: number;

  constructor(code: string, openedFrom: string, now: number) {
    this.code = code;
    this.openedFrom = openedFrom;
    this.playedAt = now;
  }

  /** The game has ended, and the players are looking at the results. */
  get over(): boolean {
    const { phase } = this.host.world;
    return phase === Phase.Won || phase === Phase.Lost;
  }

  broadcastRoster(): void {
    const players = [...this.members.values()].map((m) => ({ id: m.id, name: m.name, online: m.client !== null }));
    for (const m of this.members.values()) if (m.client) sendJson(m.client, { t: 'roster', players });
  }

  step(now: number): void {
    for (const m of this.members.values())
      if (m.client && now - m.heardAt >= ABSENT_AFTER_MS) this.host.setAbsent(m.id, true);
    const { world } = this.host;
    if (world.phase === Phase.Playing && world.activePlayers() > 0) this.playedAt = now;
    const out = this.host.step();
    if (!out) return;
    for (const m of this.members.values()) {
      const news = out.get(m.id);
      if (!m.client || !news) continue;
      if (news.run) sendJson(m.client, { t: 'run', run: news.run });
      m.client.write(news.snapshot);
    }
  }
}

function sendJson(c: Client, m: ServerMessage): void {
  c.write(JSON.stringify(m));
}

/** Closes too: otherwise, a client that never reads would pile up one reply per message. */
function refuse(c: Client, reason: ErrorReason): void {
  sendJson(c, { t: 'error', reason });
  c.close();
}

function cleanName(raw: string): string {
  const name = raw
    .replace(/[\p{C}<>]/gu, '')
    .trim()
    .slice(0, 14);
  return name || 'Pastor';
}

export class RoomManager {
  readonly rooms = new Map<string, Room>();
  private readonly seats = new Map<Client, { room: Room; member: Member }>();
  private readonly now: () => number;
  private readonly log: Log;
  private readonly save: SaveRecording;
  private readonly messages: RateLimit<Client>;
  private readonly wrongCodes: RateLimit<string>;
  private readonly entries: RateLimit<string>;
  private closing = false;
  private drainingSince: number | null = null;

  constructor(now: () => number = Date.now, log: Log = () => {}, save: SaveRecording = () => undefined) {
    this.now = now;
    this.log = log;
    this.save = save;
    this.messages = new RateLimit(MESSAGES, now);
    this.wrongCodes = new RateLimit(WRONG_CODES, now);
    this.entries = new RateLimit(ENTRIES, now);
  }

  onText(client: Client, text: string): void {
    if (!this.accept(client)) return;
    const msg = parseCommand(text);
    if (!msg) return refuse(client, 'bad-request');
    if (msg === 'outdated') return refuse(client, 'outdated');

    const seat = this.seats.get(client);
    if (seat) {
      const { room, member } = seat;
      // Another game in the same room would keep the process waiting for as long as they like to play.
      if (msg.t === 'restart' && this.drainingSince !== null && room.over) this.close(room, 'restarting');
      else if (isGameCommand(msg)) this.guard(room, () => room.host.command(member.id, msg));
      else if (msg.t === 'leave') {
        this.vacate(client, room, member);
        this.guard(room, () => {
          this.free(room, member);
          this.settle(room);
        });
        client.close();
      }
      return;
    }
    if (msg.t === 'create') {
      if (this.drainingSince !== null) return refuse(client, 'draining');
      if (this.rooms.size >= MAX_ROOMS) return refuse(client, 'busy');
      const own = [...this.rooms.values()].filter((r) => r.openedFrom === client.address);
      if (own.length >= MAX_ROOMS_PER_ADDRESS) return refuse(client, 'too-many-rooms');
      if (this.entries.reached(client.address)) return refuse(client, 'too-many-tries');
      const room = new Room(this.newCode(), client.address, this.now());
      this.rooms.set(room.code, room);
      this.log({ event: 'room-created', room: room.code });
      this.guard(room, () => this.enter(client, room, msg.name), client);
    } else if (msg.t === 'join') {
      // Before looking: a right guess must not stand out from the wrong ones.
      if (this.wrongCodes.reached(client.address) || this.entries.reached(client.address))
        return refuse(client, 'too-many-tries');
      const room = this.rooms.get(msg.code.toUpperCase());
      if (room) return this.guard(room, () => this.enter(client, room, msg.name), client);
      this.wrongCodes.spend(client.address);
      refuse(client, 'not-found');
    } else if (msg.t === 'resume') {
      if (this.entries.reached(client.address)) return refuse(client, 'too-many-tries');
      const room = this.rooms.get(msg.code.toUpperCase());
      const member = room && [...room.members.values()].find((m) => m.token === msg.token);
      if (room && member) this.guard(room, () => this.attach(client, room, member, true), client);
      else refuse(client, 'not-found');
    } else refuse(client, 'bad-request');
  }

  onBinary(client: Client, data: Uint8Array): void {
    if (!this.accept(client)) return;
    const seat = this.seats.get(client);
    const input = seat && decodeInput(data);
    if (!seat || !input) return;
    const { room, member } = seat;
    member.heardAt = this.now();
    this.guard(room, () => {
      room.host.setAbsent(member.id, false);
      room.host.input(member.id, input);
    });
  }

  onClose(client: Client): void {
    const seat = this.seats.get(client);
    if (!seat) return;
    const { room, member } = seat;
    this.vacate(client, room, member);
    member.offlineSince = this.now();
    this.guard(room, () => {
      room.host.setAbsent(member.id, true);
      this.settle(room);
    });
  }

  /** From here on no rooms are opened. Those there are go on, and take back whoever loses the connection. */
  drain(): void {
    if (this.drainingSince !== null) return;
    this.drainingSince = this.now();
    this.log({ event: 'drain', rooms: this.rooms.size });
  }

  /** Whether it was asked to drain and nobody would lose anything if the process ended. */
  get drained(): boolean {
    return this.drainingSince !== null && this.rooms.size === 0;
  }

  /** Tells every player that the server is going away. From here on it only refuses. */
  shutdown(): void {
    this.closing = true;
    for (const room of this.rooms.values()) this.close(room, 'restarting');
  }

  private accept(client: Client): boolean {
    if (this.closing) refuse(client, 'restarting');
    else if (this.messages.reached(client)) refuse(client, 'too-many-tries');
    else {
      this.messages.spend(client);
      return true;
    }
    return false;
  }

  step(): void {
    for (const room of this.rooms.values()) this.guard(room, () => room.step(this.now()));
  }

  /** Libera asientos abandonados y salas vacías. */
  sweep(): void {
    for (const room of this.rooms.values()) this.guard(room, () => this.sweepRoom(room));
  }

  private sweepRoom(room: Room): void {
    const members = [...room.members.values()];
    const goneFor = (m: Member, ms: number): boolean => !m.client && m.offlineSince <= this.now() - ms;
    if (room.host.world.phase === Phase.Lobby && members.every((m) => goneFor(m, EMPTY_LOBBY_MS))) {
      this.rooms.delete(room.code);
      return;
    }
    if (this.drainingSince !== null && this.now() - Math.max(room.playedAt, this.drainingSince) >= DRAIN_IDLE_MS)
      return this.close(room, 'restarting');
    let changed = false;
    for (const m of members) {
      if (!goneFor(m, SEAT_GRACE_MS)) continue;
      this.free(room, m);
      changed = true;
    }
    if (changed) this.settle(room);
  }

  private free(room: Room, member: Member): void {
    room.members.delete(member.id);
    room.host.leave(member.id);
  }

  /** After someone goes: a room without seats taken ends at once. */
  private settle(room: Room): void {
    if (room.members.size > 0) room.broadcastRoster();
    else this.rooms.delete(room.code);
  }

  /** Runs code of one room. If it throws, only that room ends. `newcomer` is a client that may have no seat yet. */
  private guard(room: Room, action: () => void, newcomer?: Client): void {
    try {
      action();
    } catch (error) {
      const { message, stack } = error instanceof Error ? error : new Error(String(error));
      this.log({ event: 'error', room: room.code, message, stack, recording: this.save(room.host.recording) });
      this.close(room, 'room-failed', newcomer);
    }
  }

  private close(room: Room, reason: ErrorReason, newcomer?: Client): void {
    this.rooms.delete(room.code);
    const audience = new Set(newcomer && [newcomer]);
    for (const m of room.members.values()) {
      if (!m.client) continue;
      audience.add(m.client);
      this.vacate(m.client, room, m);
    }
    for (const client of audience) refuse(client, reason);
  }

  private enter(client: Client, room: Room, name: string): void {
    const id = room.host.join();
    if (id === null) return refuse(client, 'full');
    const member: Member = {
      id,
      name: cleanName(name),
      token: randomBytes(16).toString('hex'),
      client: null,
      offlineSince: 0,
      heardAt: 0,
    };
    room.members.set(id, member);
    this.attach(client, room, member, false);
  }

  private attach(client: Client, room: Room, member: Member, resumed: boolean): void {
    const old = member.client;
    if (old) {
      this.vacate(old, room, member);
      refuse(old, 'replaced');
    }
    member.client = client;
    member.heardAt = this.now();
    this.entries.spend(client.address);
    this.seats.set(client, { room, member });
    this.log({ event: 'join', room: room.code, player: member.id, resumed });
    room.host.reconnect(member.id);
    room.host.setAbsent(member.id, false);
    sendJson(client, {
      t: 'welcome',
      id: member.id,
      code: room.code,
      token: member.token,
      snapshotEvery: SNAPSHOT_EVERY,
    });
    room.broadcastRoster();
  }

  private vacate(client: Client, room: Room, member: Member): void {
    this.seats.delete(client);
    member.client = null;
    this.log({ event: 'leave', room: room.code, player: member.id, latency: client.latency?.() ?? null });
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < 4; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
      if (!this.rooms.has(code)) return code;
    }
  }
}

/** Reloj de paso fijo: compensa la imprecisión de setInterval sin acumular retraso infinito. */
export function startClock(step: () => void): () => void {
  const dt = 1000 / TICK_RATE;
  let last = performance.now(),
    acc = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    acc = Math.min(acc + now - last, dt * 5);
    last = now;
    while (acc >= dt) {
      step();
      acc -= dt;
    }
  }, dt / 2);
  return () => clearInterval(timer);
}
