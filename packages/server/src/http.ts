import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { addressKey } from './limits.ts';
import type { Client, RoomManager } from './rooms.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

/** What the network needs from the rooms. `pnpm ver` puts a simulated network in between. */
export type Rooms = Pick<RoomManager, 'rooms' | 'onText' | 'onBinary' | 'onClose'>;

export interface GameServer {
  http: Server;
  wss: WebSocketServer;
  /** Drops the connections that did not answer the previous call and asks the rest again. */
  checkAlive(): void;
}

/**
 * Serves the client build in `dist` and connects each WebSocket to the rooms. The caller listens and keeps time.
 * `behindProxy` takes the visitor's address from the proxy. Without a proxy, anyone could write any address there.
 */
export function createGameServer(manager: Rooms, dist: string, behindProxy = false): GameServer {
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

    const file = normalize(join(dist, path === '/' ? 'index.html' : path));
    if (!file.startsWith(dist + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end('No encontrado');
      return;
    }
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      // Vite pone un hash en el nombre de los assets: se pueden cachear para siempre.
      'cache-control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
      'x-content-type-options': 'nosniff',
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 1024, perMessageDeflate: false });
  const alive = new WeakSet<object>();

  wss.on('connection', (ws, req) => {
    req.socket.setNoDelay(true);
    // The proxy adds the address it sees at the end; what comes before was written by the visitor.
    const forwarded = behindProxy
      ? String(req.headers['x-forwarded-for'] ?? '')
          .split(',')
          .at(-1)
          ?.trim()
      : '';
    const client: Client = {
      address: addressKey(forwarded || (req.socket.remoteAddress ?? '')),
      send: (d) => ws.send(d),
      pending: () => ws.bufferedAmount,
      close: () => {
        // ws goes on delivering messages until the other side closes too, which a hostile client never does.
        ws.removeAllListeners('message');
        ws.close();
      },
    };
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
        ws.ping();
      }
    },
  };
}
