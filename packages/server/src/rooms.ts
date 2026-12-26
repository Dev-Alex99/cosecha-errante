import { randomBytes, randomInt } from 'node:crypto';
import { GameHost, TICK_RATE, decodeInput, parseCommand, type ServerMessage } from '@ce/shared';
import type { Log } from './log.ts';
import type { SaveRecording } from './recordings.ts';

export interface Client {
  send(data: string | Uint8Array): void;
  /** Bytes pendientes de salir; sirve para no ahogar conexiones lentas. */
  pending(): number;
  close(): void;
}

interface Member {
  id: number;
  name: string;
  token: string;
  client: Client | null;
  offlineSince: number;
}

const SNAPSHOT_EVERY = 2;
const MAX_PENDING = 64 * 1024;
const RECONNECT_GRACE_MS = 45_000;
const MAX_ROOMS = 200;
// Sin 0/O ni 1/I: el código se dicta por voz.
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class Room {
  readonly code: string;
  readonly host = new GameHost(SNAPSHOT_EVERY, () => randomInt(2 ** 32));
  readonly members = new Map<number, Member>();

  constructor(code: string) {
    this.code = code;
  }

  broadcastRoster(): void {
    const players = [...this.members.values()].map((m) => ({ id: m.id, name: m.name, online: m.client !== null }));
    for (const m of this.members.values()) if (m.client) sendJson(m.client, { t: 'roster', players });
  }

  step(): void {
    const out = this.host.step();
    if (!out) return;
    for (const m of this.members.values()) {
      const data = out.get(m.id);
      if (m.client && data && m.client.pending() < MAX_PENDING) send(m.client, data);
    }
  }
}

/** A client that cannot be written to loses its connection, not the room: the others must still get their message. */
function send(c: Client, data: string | Uint8Array): void {
  try {
    c.send(data);
  } catch {
    c.close();
  }
}

function sendJson(c: Client, m: ServerMessage): void {
  send(c, JSON.stringify(m));
}

/** Closes too: otherwise, a client that never reads would pile up one reply per message. */
function refuse(c: Client, reason: Extract<ServerMessage, { t: 'error' }>['reason']): void {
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

  constructor(now: () => number = Date.now, log: Log = () => {}, save: SaveRecording = () => undefined) {
    this.now = now;
    this.log = log;
    this.save = save;
  }

  onText(client: Client, text: string): void {
    const msg = parseCommand(text);
    if (!msg) return refuse(client, 'bad-request');

    const seat = this.seats.get(client);
    if (seat) {
      const { host } = seat.room;
      if (msg.t === 'start') this.guard(seat.room, () => host.start());
      else if (msg.t === 'restart') this.guard(seat.room, () => host.restart());
      return;
    }
    if (msg.t === 'create') {
      if (this.rooms.size >= MAX_ROOMS) return refuse(client, 'busy');
      const room = new Room(this.newCode());
      this.rooms.set(room.code, room);
      this.log({ event: 'room-created', room: room.code });
      this.guard(room, () => this.enter(client, room, msg.name), client);
    } else if (msg.t === 'join') {
      const room = this.rooms.get(msg.code.toUpperCase());
      if (room) this.guard(room, () => this.enter(client, room, msg.name), client);
      else refuse(client, 'not-found');
    } else if (msg.t === 'resume') {
      const room = this.rooms.get(msg.code.toUpperCase());
      const member = room && [...room.members.values()].find((m) => m.token === msg.token);
      if (room && member) this.guard(room, () => this.attach(client, room, member, true), client);
      else refuse(client, 'not-found');
    } else refuse(client, 'bad-request');
  }

  onBinary(client: Client, data: Uint8Array): void {
    const seat = this.seats.get(client);
    const input = seat && decodeInput(data);
    if (seat && input) this.guard(seat.room, () => seat.room.host.input(seat.member.id, input));
  }

  onClose(client: Client): void {
    const seat = this.seats.get(client);
    if (!seat) return;
    this.vacate(client, seat.room, seat.member);
    seat.member.client = null;
    seat.member.offlineSince = this.now();
    seat.room.broadcastRoster();
  }

  step(): void {
    for (const room of this.rooms.values()) this.guard(room, () => room.step());
  }

  /** Libera asientos abandonados y salas vacías. */
  sweep(): void {
    const limit = this.now() - RECONNECT_GRACE_MS;
    for (const room of this.rooms.values()) this.guard(room, () => this.sweepRoom(room, limit));
  }

  private sweepRoom(room: Room, limit: number): void {
    let changed = false;
    for (const m of room.members.values()) {
      if (m.client || m.offlineSince > limit) continue;
      room.members.delete(m.id);
      room.host.leave(m.id);
      changed = true;
    }
    if (room.members.size === 0) this.rooms.delete(room.code);
    else if (changed) room.broadcastRoster();
  }

  /** Runs code of one room. If it throws, only that room ends. `newcomer` is a client that may have no seat yet. */
  private guard(room: Room, action: () => void, newcomer?: Client): void {
    try {
      action();
    } catch (error) {
      this.rooms.delete(room.code);
      const { message, stack } = error instanceof Error ? error : new Error(String(error));
      this.log({ event: 'error', room: room.code, message, stack, recording: this.save(room.host.recording) });
      const audience = new Set(newcomer && [newcomer]);
      for (const m of room.members.values()) {
        if (!m.client) continue;
        this.vacate(m.client, room, m);
        audience.add(m.client);
      }
      for (const client of audience) refuse(client, 'room-failed');
    }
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
    };
    room.members.set(id, member);
    this.attach(client, room, member, false);
  }

  private attach(client: Client, room: Room, member: Member, resumed: boolean): void {
    const old = member.client;
    if (old) {
      this.vacate(old, room, member);
      old.close();
    }
    member.client = client;
    this.seats.set(client, { room, member });
    this.log({ event: 'join', room: room.code, player: member.id, resumed });
    room.host.resetInputs(member.id);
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
    this.log({ event: 'leave', room: room.code, player: member.id });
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
