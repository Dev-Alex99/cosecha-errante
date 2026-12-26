import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { logLine } from './log.ts';
import { RoomManager, startClock, type Client } from './rooms.ts';

// Only reports: Node still prints the error and exits, as without this line.
process.on('uncaughtExceptionMonitor', ({ message, stack }) => logLine({ event: 'error', message, stack }));

/** 0 asks the system for a free port; the `start` line of the log says which one. */
const PORT = Number(process.env.PORT || 8787);
/** Without it, the server listens on every network interface. */
const LISTEN_HOST = process.env.LISTEN_HOST || undefined;
const DIST = fileURLToPath(new URL('../../client/dist', import.meta.url));
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const manager = new RoomManager(Date.now, logLine);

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

  const file = normalize(join(DIST, path === '/' ? 'index.html' : path));
  if (!file.startsWith(DIST + sep) || !existsSync(file) || !statSync(file).isFile()) {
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
  const client: Client = { send: (d) => ws.send(d), pending: () => ws.bufferedAmount, close: () => ws.close() };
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

startClock(() => manager.step());
setInterval(() => {
  manager.sweep();
  for (const ws of wss.clients) {
    if (!alive.has(ws)) {
      ws.terminate();
      continue;
    }
    alive.delete(ws);
    ws.ping();
  }
}, 10_000);

// ws forwards the errors of the HTTP server here, such as a port that is already taken.
wss.on('error', (error: NodeJS.ErrnoException) => {
  const message =
    error.code === 'EADDRINUSE' ? `port ${PORT} is already in use: choose another one with PORT` : error.message;
  logLine({ event: 'error', message });
  process.exit(1);
});
http.listen(PORT, LISTEN_HOST, () => logLine({ event: 'start', port: (http.address() as AddressInfo).port }));
