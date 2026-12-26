import { createServer, type Server } from 'node:http';
import { WebSocketServer } from 'ws';
import { Connection } from './connection.ts';
import { addressKey } from './limits.ts';
import { mayConnect } from './origins.ts';
import type { RoomManager } from './rooms.ts';
import { serveFile } from './static.ts';

/** What the network needs from the rooms. `pnpm ver` puts a simulated network in between. */
export type Rooms = Pick<RoomManager, 'rooms' | 'onText' | 'onBinary' | 'onClose'>;

export interface GameServer {
  http: Server;
  wss: WebSocketServer;
  /** Drops the connections that did not answer the previous call and asks the rest again. */
  checkAlive(): void;
}

export interface ServerOptions {
  /** Takes the visitor's address from the proxy. Without a proxy, anyone could write any address there. */
  behindProxy?: boolean;
  /** Pages of other sites that may play here. By default, only the one this server gives. */
  allowedOrigins?: ReadonlySet<string>;
}

/** Serves the client build in `dist` and connects each WebSocket to the rooms. The caller listens and keeps time. */
export function createGameServer(
  manager: Rooms,
  dist: string,
  { behindProxy = false, allowedOrigins = new Set() }: ServerOptions = {},
): GameServer {
  const http = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405).end();
      return;
    }
    let path: string;
    try {
      path = decodeURIComponent((req.url ?? '/').split('?')[0]);
    } catch {
      res.writeHead(400).end();
      return;
    }
    if (path === '/health') {
      res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify({ ok: true, rooms: manager.rooms.size }));
      return;
    }

    serveFile(req, res, dist, path);
  });

  const wss = new WebSocketServer({
    server: http,
    path: '/ws',
    maxPayload: 1024,
    perMessageDeflate: false,
    verifyClient: ({ req }, answer) => answer(mayConnect(req.headers.origin, req.headers.host, allowedOrigins), 403),
  });
  const alive = new WeakSet<object>();
  const connections = new WeakMap<object, Connection>();

  wss.on('connection', (ws, req) => {
    req.socket.setNoDelay(true);
    // The proxy adds the address it sees at the end; what comes before was written by the visitor.
    const forwarded = behindProxy
      ? String(req.headers['x-forwarded-for'] ?? '')
          .split(',')
          .at(-1)
          ?.trim()
      : '';
    const client = new Connection(ws, addressKey(forwarded || (req.socket.remoteAddress ?? '')));
    connections.set(ws, client);
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    ws.on('message', (data, isBinary) => {
      const bytes = data as Buffer;
      if (isBinary) manager.onBinary(client, bytes);
      else manager.onText(client, bytes.toString('utf8'));
    });
    ws.on('close', () => manager.onClose(client));
    ws.on('error', () => ws.terminate());
  });

  return {
    http,
    wss,
    checkAlive() {
      for (const ws of wss.clients) {
        if (!alive.has(ws)) {
          ws.terminate();
          continue;
        }
        alive.delete(ws);
        connections.get(ws)?.ping();
      }
    },
  };
}
