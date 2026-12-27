import { PROTOCOL_VERSION, encodeInput, type ServerMessage } from '@ce/shared';
import type { Client } from '../src/connection.ts';
import { RoomManager } from '../src/rooms.ts';

/** Someone connected who keeps what they are told. */
export class Fake implements Client {
  json: ServerMessage[] = [];
  closed = false;
  readonly address: string;
  constructor(address = '10.0.0.1') {
    this.address = address;
  }
  write(d: string | Uint8Array): void {
    if (typeof d === 'string') this.json.push(JSON.parse(d));
  }
  close(): void {
    this.closed = true;
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> {
    return this.json.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }>;
  }
}
export const say = (m: RoomManager, c: Client, o: object): void =>
  m.onText(c, JSON.stringify({ v: PROTOCOL_VERSION, ...o }));

/** Standing still. */
export const INPUT = encodeInput({ seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });

/** A room with `n` players and a clock the test moves. */
export function room(n: number) {
  const clock = { now: 0 };
  const m = new RoomManager(() => clock.now);
  const players = Array.from({ length: n }, () => new Fake());
  say(m, players[0], { t: 'create', name: 'Ana' });
  const { code } = players[0].last('welcome');
  for (const c of players.slice(1)) say(m, c, { t: 'join', name: 'x', code });
  return { clock, m, players, code, world: () => m.rooms.get(code)!.host.world };
}
export const seatOf = (c: Fake): { code: string; token: string } => {
  const { code, token } = c.last('welcome');
  return { code, token };
};
