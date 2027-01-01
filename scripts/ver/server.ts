import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { createGameServer, type GameServer, type Rooms } from '../../packages/server/src/http.ts';
import type { LogEvent } from '../../packages/server/src/log.ts';
import type { Client } from '../../packages/server/src/connection.ts';
import { RoomManager } from '../../packages/server/src/rooms.ts';
import {
  Phase,
  TICK_RATE,
  encodeCommand,
  encodeInput,
  type BiomeId,
  type World,
} from '../../packages/shared/src/index.ts';
import { buildWorld, type Scenario } from '../../packages/shared/src/scenarios.ts';
import { botInput } from '../../packages/shared/test/bot.ts';
import type { Options } from './options.ts';
import { Wire } from './wire.ts';

const TICK_MS = 1000 / TICK_RATE;
const BOT_NAMES = ['Alba', 'Bruno', 'Cira'];
/** Ticks between the reflexes of a bot, as in the balance report. */
const BOT_REACTION = 22;

/**
 * The real rooms and WebSocket server, inside this process and with a clock that moves only when asked. So there is no
 * server process to leave behind, and game time does not depend on how long a picture takes.
 */
export class ScenarioServer {
  readonly log: string[] = [];
  readonly errors: string[] = [];
  /** Messages that reached the server from the page, and those handed to the page. */
  received = 0;
  delivered = 0;
  world!: World;
  private now = 0;
  private nextTick = TICK_MS;
  private seq = 0;
  private running = false;
  private wake = (): void => {};
  private unfreeze = (): void => {};
  private current = (): World => this.world;
  private readonly up = new Wire(1);
  private readonly down = new Wire(2);
  private readonly manager = new RoomManager(
    () => this.now,
    (event) => this.record(event),
  );
  private readonly bots = new Map<number, Client>();
  private readonly server: GameServer;

  constructor(dist: string) {
    const { manager } = this;
    const wrapped = new Map<Client, Client>();
    const wrap = (client: Client): Client => {
      let far = wrapped.get(client);
      if (!far) {
        const write: Client['write'] = (data) =>
          this.down.send(this.now, () => {
            this.delivered++;
            client.write(data);
          });
        // Through the wire as well, or it would overtake the message that explains it.
        const close: Client['close'] = () => this.down.send(this.now, () => client.close());
        far = { address: client.address, write, close };
        wrapped.set(client, far);
      }
      return far;
    };
    const arrive = (deliver: () => void): void => {
      this.received++;
      this.up.send(this.now, () => this.guard(deliver));
      this.wake();
    };
    const rooms: Rooms = {
      rooms: manager.rooms,
      onText: (client, text) => arrive(() => manager.onText(wrap(client), text)),
      onBinary: (client, data) => arrive(() => manager.onBinary(wrap(client), data)),
      onClose: (client) => this.guard(() => manager.onClose(wrap(client))),
    };
    this.server = createGameServer(rooms, dist);
  }

  async listen(): Promise<string> {
    const { http } = this.server;
    http.listen(0, '127.0.0.1');
    await once(http, 'listening');
    const { port } = http.address() as AddressInfo;
    this.record({ event: 'start', port });
    return `http://127.0.0.1:${port}`;
  }

  close(): void {
    for (const ws of this.server.wss.clients) ws.terminate();
    this.server.http.close();
    this.server.http.closeAllConnections();
  }

  private record(event: LogEvent): void {
    this.log.push(JSON.stringify({ ms: Math.round(this.now), ...event }));
    if (event.event === 'error') this.errors.push(event.message);
  }

  private guard(run: () => void): void {
    try {
      run();
    } catch (error) {
      const { message, stack } = error instanceof Error ? error : new Error(String(error));
      this.record({ event: 'error', message, stack });
    }
  }

  /** Waits until the server has every message the page says it has sent. */
  async receive(sent: number): Promise<void> {
    while (this.received < sent) {
      const { promise, resolve, reject } = Promise.withResolvers<void>();
      const timer = setTimeout(() => reject(new Error('el servidor dejó de recibir los mensajes de la página')), 5000);
      this.wake = resolve;
      try {
        await promise;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  /** Puts the room of the page in the scenario, with bots in the other seats. The world stays still until `run`. */
  enter(scenario: Scenario): void {
    const [room] = this.manager.rooms.values();
    for (let id = 1; id < scenario.players; id++) {
      const bot: Client = { address: 'bot', write: () => {}, close: () => {} };
      this.manager.onText(bot, encodeCommand({ t: 'join', name: BOT_NAMES[id - 1], code: room.code }));
      this.bots.set(id, bot);
    }
    const world = buildWorld(scenario);
    room.host.world = world;
    this.world = world;
    this.current = () => room.host.world;
    this.freeze();
  }

  /** A room that somebody else has made, who plays in it as a bot. Gives its code: whoever comes with it has the seat 1. */
  invite(seed: number): string {
    const bot: Client = { address: 'bot', write: () => {}, close: () => {} };
    this.manager.onText(bot, encodeCommand({ t: 'create', name: BOT_NAMES[0] }));
    this.bots.set(0, bot);
    const [room] = this.manager.rooms.values();
    room.host.world = buildWorld({ seed, players: 1, setUp: () => {} });
    this.current = () => room.host.world;
    this.world = room.host.world;
    this.running = true;
    return room.code;
  }

  /** The beast walks there, from now on and every day. */
  sail(biome: BiomeId): void {
    this.world.route = this.world.biome = biome;
  }

  /** The world stays as it is, also what the bots do, until `run`. */
  freeze(): void {
    const { world } = this;
    const step = world.step.bind(world);
    world.step = () => {
      world.tick++;
    };
    this.unfreeze = () => {
      world.step = step;
    };
    this.running = false;
  }

  /** From here on the world moves and the network is the one asked for. */
  run(net: Options['net']): void {
    this.unfreeze();
    this.unfreeze = () => {};
    this.up.net = this.down.net = net;
    this.running = true;
  }

  advance(ms: number): void {
    this.now += ms;
    this.up.release(this.now);
    // The margin absorbs the rounding of adding up frames.
    while (this.nextTick <= this.now + 1e-6) {
      this.nextTick += TICK_MS;
      if (this.running && this.world.phase === Phase.Playing) this.moveBots();
      this.guard(() => this.manager.step());
      // Starting again replaces it.
      this.world = this.current();
    }
    this.down.release(this.now);
  }

  private moveBots(): void {
    this.seq++;
    for (const [id, bot] of this.bots) {
      const player = this.world.players.get(id);
      if (player) this.manager.onBinary(bot, encodeInput(botInput(this.world, player, this.seq, BOT_REACTION)));
    }
  }
}
