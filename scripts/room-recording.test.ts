import { expect, it } from 'vitest';
import type { Client } from '../packages/server/src/connection.ts';
import { ABSENT_AFTER_MS, RoomManager } from '../packages/server/src/rooms.ts';
import { StateHash } from '../packages/shared/src/hash.ts';
import { PROTOCOL_VERSION, Replay, encodeInput, type ServerMessage } from '../packages/shared/src/index.ts';

// Here because it needs the server and the hash, which only tools and the tests of shared may import.
it('a room where people go silent, lose the network, leave and come back replays the same', () => {
  let now = 0;
  const manager = new RoomManager(() => now);
  const newClient = (): Client & { token: string } => {
    const client = {
      address: '10.0.0.1',
      token: '',
      write: (data: string | Uint8Array): void => {
        const message = typeof data === 'string' ? (JSON.parse(data) as ServerMessage) : null;
        if (message?.t === 'welcome') client.token = message.token;
      },
      close: () => {},
    };
    return client;
  };
  const say = (client: Client, command: object): void =>
    manager.onText(client, JSON.stringify({ v: PROTOCOL_VERSION, ...command }));

  let [a, b] = [newClient(), newClient()];
  say(a, { t: 'create', name: 'a' });
  const [[code, { host }]] = manager.rooms;
  say(b, { t: 'join', name: 'b', code });
  say(a, { t: 'start' });
  const live = new StateHash();
  const { world } = host;
  const step = world.step.bind(world);
  world.step = () => {
    step();
    live.add(world);
  };
  let seq = 0;
  const play = (ms: number, ...clients: Client[]): void => {
    for (const end = now + ms; now < end; now += 1000 / 30) {
      seq++;
      const input = encodeInput({
        seq,
        mx: seq % 90 < 45 ? 90 : -90,
        my: 0,
        ax: seq % 300,
        ay: 9,
        buttons: 1,
        crop: 0,
      });
      for (const client of clients) manager.onBinary(client, input);
      manager.step();
    }
  };
  const states = new Set<string>();
  const see = (): void => void states.add([...world.players.values()].map((p) => (p.absent ? '-' : p.id)).join(''));

  play(3000, a, b);
  see();
  // One goes silent, with the connection open, and comes back with the next input.
  play(ABSENT_AFTER_MS + 1000, a);
  see();
  play(1000, a, b);
  // Both lose the network: time stops until one of them resumes.
  const { token } = b;
  manager.onClose(a);
  manager.onClose(b);
  see();
  const { tick } = world;
  play(5000);
  expect(world.tick).toBe(tick);
  b = newClient();
  say(b, { t: 'resume', code, token });
  play(2000, b);
  see();
  const back = newClient();
  say(back, { t: 'resume', code, token: a.token });
  a = back;
  // One leaves, a stranger comes in, and the first one goes back to that body.
  say(b, { t: 'leave' });
  play(1000, a);
  const stranger = newClient();
  say(stranger, { t: 'join', name: 'c', code });
  play(2000, a, stranger);
  see();
  const again = newClient();
  say(again, { t: 'join', name: 'b', code, token });
  play(2000, a, stranger, again);
  see();
  expect([...states]).toEqual(['01', '0-', '--', '-1', '02', '021']);

  const game = new Replay(host.recording!);
  const replayed = new StateHash();
  while (game.next()) replayed.add(game.world);
  expect(game.world.tick).toBe(world.tick);
  expect(replayed.toString()).toBe(live.toString());
});
