import { randomBytes, randomInt } from 'node:crypto';
import {
  Keeper,
  RecordedHost,
  Phase,
  SEAT_GRACE_MS,
  TICK_RATE,
  decodeInput,
  isGameCommand,
  parseCommand,
  type ClientMessage,
  type ErrorReason,
  type Saved,
  type ServerMessage,
} from '@ce/shared';
import type { Client } from './connection.ts';
import { ENTRIES, MAX_ROOMS_PER_ADDRESS, MESSAGES, NEW_VILLAGES, RateLimit, WRONG_CODES } from './limits.ts';
import type { Log } from './log.ts';
import type { SaveRecording } from './recordings.ts';
import { CODE_CHARS, NO_VILLAGES, isEmpty, villageCode, type Villages } from './villages.ts';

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

class Room {
  readonly code: string;
  /** Address of whoever created it. */
  readonly openedFrom: string;
  readonly host: RecordedHost;
  readonly keeper = new Keeper();
  /** The code of its village, once it is kept, and whether the last thing that had to be written is. */
  village: string | null = null;
  kept = true;
  readonly members = new Map<number, Member>();
  /** The key of whoever left each seat free: what they had waits there. */
  readonly left = new Map<number, string>();
  /** The last time somebody was playing, or when the room was opened. */
  playedAt: number;

  constructor(code: string, openedFrom: string, now: number, saved: Saved | null) {
    this.host = new RecordedHost(SNAPSHOT_EVERY, () => randomInt(2 ** 32), saved);
    this.code = code;
    this.openedFrom = openedFrom;
    this.playedAt = now;
  }

  /** The game has ended, and the players are looking at the results. */
  get over(): boolean {
    const { phase } = this.host.world;
    return phase === Phase.Won || phase === Phase.Lost;
  }

  /** Only to `one`, or to everybody. */
  tellVillage(one?: Client): void {
    const { village, kept, members } = this;
    if (!village && kept) return;
    const audience = one ? [one] : [...members.values()].flatMap(({ client }) => client ?? []);
    for (const client of audience) sendJson(client, { t: 'village', code: village ?? '', kept });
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
  /** Those whose village is kept, by its code: nobody opens it twice. */
  private readonly byVillage = new Map<string, Room>();
  private readonly seats = new Map<Client, { room: Room; member: Member }>();
  private readonly now: () => number;
  private readonly log: Log;
  private readonly save: SaveRecording;
  private readonly villages: Villages;
  private readonly messages: RateLimit<Client>;
  private readonly wrongCodes: RateLimit<string>;
  private readonly entries: RateLimit<string>;
  private readonly newVillages: RateLimit<string>;
  private closing = false;
  private drainingSince: number | null = null;

  constructor(
    now: () => number = Date.now,
    log: Log = () => {},
    save: SaveRecording = () => undefined,
    villages: Villages = NO_VILLAGES,
  ) {
    this.now = now;
    this.log = log;
    this.save = save;
    this.villages = villages;
    this.messages = new RateLimit(MESSAGES, now);
    this.wrongCodes = new RateLimit(WRONG_CODES, now);
    this.entries = new RateLimit(ENTRIES, now);
    this.newVillages = new RateLimit(NEW_VILLAGES, now);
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
      this.open(client, msg.name);
    } else if (msg.t === 'join') {
      // Before looking: a right guess must not stand out from the wrong ones.
      if (this.wrongCodes.reached(client.address) || this.entries.reached(client.address))
        return refuse(client, 'too-many-tries');
      const village = villageCode(msg.code),
        room = village ? this.byVillage.get(village) : this.rooms.get(msg.code.toUpperCase());
      if (room) return this.guard(room, () => this.welcome(client, room, msg), client);
      const saved = village ? this.villages.read(village) : 'missing';
      if (village && typeof saved === 'object') return this.open(client, msg.name, msg.seat, { code: village, saved });
      if (saved === 'strange') return refuse(client, 'strange-village');
      if (saved === 'away') return refuse(client, 'villages-away');
      this.wrongCodes.spend(client.address);
      refuse(client, village ? 'no-village' : 'not-found');
    } else if (msg.t === 'resume') {
      if (this.entries.reached(client.address)) return refuse(client, 'too-many-tries');
      const room = this.rooms.get(msg.code.toUpperCase());
      const member = room && [...room.members.values()].find((m) => m.token === msg.token);
      if (room && member) this.guard(room, () => this.attach(client, room, member, true), client);
      else refuse(client, 'not-found');
    } else refuse(client, 'bad-request');
  }

  private open(client: Client, name: string, seat?: number, village?: { code: string; saved: Saved }): void {
    if (this.drainingSince !== null) return refuse(client, 'draining');
    if (this.rooms.size >= MAX_ROOMS) return refuse(client, 'busy');
    const own = [...this.rooms.values()].filter((r) => r.openedFrom === client.address);
    if (own.length >= MAX_ROOMS_PER_ADDRESS) return refuse(client, 'too-many-rooms');
    if (this.entries.reached(client.address)) return refuse(client, 'too-many-tries');
    const room = new Room(this.newCode(), client.address, this.now(), village?.saved ?? null);
    this.rooms.set(room.code, room);
    if (village) this.settleIn(room, village.code);
    this.log({ event: 'room-created', room: room.code });
    this.guard(room, () => this.enter(client, room, name, seat), client);
  }

  private settleIn(room: Room, village: string): void {
    room.village = village;
    this.byVillage.set(village, room);
  }

  /** The first time that there is something to keep, its village gets a code. */
  private keep(room: Room, saved: Saved): void {
    if (!room.village) {
      if (isEmpty(saved) || !this.villages.keeps) return;
      const isTooMany = this.newVillages.reached(room.openedFrom),
        code = isTooMany ? null : this.villages.found();
      if (!code) {
        if (!room.kept) return;
        room.kept = false;
        room.tellVillage();
        const why = isTooMany ? 'too many new ones from its address' : 'there is no room for more';
        this.log({ event: 'warning', message: `the village of the room ${room.code} is not kept: ${why}` });
        return;
      }
      this.newVillages.spend(room.openedFrom);
      this.settleIn(room, code);
      room.kept = true;
      room.tellVillage();
    }
    this.villages.write(room.village!, saved, (kept) => {
      if (room.kept === kept) return;
      room.kept = kept;
      room.tellVillage();
    });
  }

  /** The room ends, and what it had is kept, unless it is the game that has failed: then, the last thing that was well. */
  private forget(room: Room, failed = false): void {
    const saved = failed ? null : room.keeper.atTheEnd(room.host.world);
    if (saved) this.keep(room, saved);
    this.rooms.delete(room.code);
    if (room.village) this.byVillage.delete(room.village);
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
    for (const room of this.rooms.values())
      this.guard(room, () => {
        room.step(this.now());
        const saved = room.keeper.after(room.host.world);
        if (saved) this.keep(room, saved);
      });
  }

  /** Libera asientos abandonados y salas vacías. */
  sweep(): void {
    for (const room of this.rooms.values()) this.guard(room, () => this.sweepRoom(room));
    this.villages.sweep();
  }

  private sweepRoom(room: Room): void {
    const members = [...room.members.values()];
    const goneFor = (m: Member, ms: number): boolean => !m.client && m.offlineSince <= this.now() - ms;
    if (room.host.world.phase === Phase.Lobby && members.every((m) => goneFor(m, EMPTY_LOBBY_MS))) {
      this.forget(room);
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
    room.left.set(member.id, member.token);
    room.host.leave(member.id);
  }

  /** After someone goes: a room without seats taken ends at once. */
  private settle(room: Room): void {
    if (room.members.size > 0) room.broadcastRoster();
    else this.forget(room);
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
    this.forget(room, reason === 'room-failed');
    const audience = new Set(newcomer && [newcomer]);
    for (const m of room.members.values()) {
      if (!m.client) continue;
      audience.add(m.client);
      this.vacate(m.client, room, m);
    }
    for (const client of audience) refuse(client, reason);
  }

  /**
   * With its key, their own seat, also from another tab or before the server knows that the connection was cut, or the one
   * that they left, if nobody has it now. Whoever only says a number does not get the seat that somebody left here.
   */
  private welcome(client: Client, room: Room, { name, seat, token }: Extract<ClientMessage, { t: 'join' }>): void {
    const own = [...room.members.values()].find((m) => m.token === token);
    if (!own) {
      const theirs = [...room.left].find(([, key]) => key === token)?.[0],
        isOfOther = seat !== undefined && room.left.has(seat);
      return this.enter(client, room, name, theirs ?? (isOfOther ? undefined : seat));
    }
    own.name = cleanName(name);
    this.attach(client, room, own, true);
  }

  private enter(client: Client, room: Room, name: string, seat?: number): void {
    const id = room.host.join(seat);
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
    room.left.delete(id);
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
    room.tellVillage(client);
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
