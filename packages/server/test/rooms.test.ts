import { describe, expect, it } from 'vitest';
import type { ServerMessage } from '@ce/shared';
import type { LogEvent } from '../src/log.ts';
import { RoomManager, type Client } from '../src/rooms.ts';

class Fake implements Client {
  json: ServerMessage[] = [];
  binary = 0;
  closed = false;
  send(d: string | Uint8Array): void {
    if (typeof d === 'string') this.json.push(JSON.parse(d));
    else this.binary++;
  }
  pending(): number {
    return 0;
  }
  close(): void {
    this.closed = true;
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> {
    return this.json.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }>;
  }
}
const say = (m: RoomManager, c: Client, o: object): void => m.onText(c, JSON.stringify(o));

describe('salas', () => {
  it('admite 4 jugadores y rechaza al quinto', () => {
    const m = new RoomManager();
    const all = Array.from({ length: 5 }, () => new Fake());
    say(m, all[0], { t: 'create', name: 'Ana' });
    const { code } = all[0].last('welcome');
    for (const c of all.slice(1)) say(m, c, { t: 'join', name: 'x', code: code.toLowerCase() });
    expect(all[3].last('roster').players).toHaveLength(4);
    expect(all[4].last('error').reason).toBe('full');
    m.step();
    m.step();
    expect(all.map((c) => c.binary)).toEqual([1, 1, 1, 1, 0]);
  });

  it('reconecta con su token y libera el asiento al expirar', () => {
    let now = 0;
    const m = new RoomManager(() => now);
    const a = new Fake(),
      b = new Fake(),
      c = new Fake();
    say(m, a, { t: 'create', name: 'Ana' });
    const { code, token, id } = a.last('welcome');
    m.onClose(a);
    now = 30_000;
    m.sweep();
    say(m, b, { t: 'resume', code, token });
    expect(b.last('welcome').id).toBe(id);
    m.onClose(b);
    now = 80_000;
    m.sweep();
    expect(m.rooms.size).toBe(0);
    say(m, c, { t: 'resume', code, token });
    expect(c.last('error').reason).toBe('not-found');
  });

  it('aguanta mensajes basura y limpia nombres', () => {
    const m = new RoomManager();
    const a = new Fake();
    for (const t of ['{', 'null', '42', '{"t":"nope"}']) m.onText(a, t);
    m.onBinary(a, new Uint8Array(3));
    expect(a.json.every((j) => j.t === 'error')).toBe(true);
    say(m, a, { t: 'create', name: '<b>\u0000Nombre larguísimo de verdad' });
    expect(a.last('roster').players[0].name).toBe('bNombre larguí');
  });

  it('registra cada entrada con su salida, también al cambiar de conexión', () => {
    const log: LogEvent[] = [];
    const m = new RoomManager(undefined, (e) => log.push(e));
    const a = new Fake(),
      b = new Fake();
    say(m, a, { t: 'create', name: 'Ana' });
    const { code, token } = a.last('welcome');
    say(m, b, { t: 'resume', code, token });
    m.onClose(a);
    m.onClose(b);
    expect(log).toEqual([
      { event: 'room-created', room: code },
      { event: 'join', room: code, player: 0, resumed: false },
      { event: 'leave', room: code, player: 0 },
      { event: 'join', room: code, player: 0, resumed: true },
      { event: 'leave', room: code, player: 0 },
    ]);
  });
});
