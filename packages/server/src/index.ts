import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { addressReader } from './address.ts';
import { createGameServer } from './http.ts';
import { logLine } from './log.ts';
import { parseOrigins } from './origins.ts';
import { parseSite } from './preview.ts';
import { codeVersion, recordingSaver } from './recordings.ts';
import { RoomManager, startClock } from './rooms.ts';
import { villagesIn } from './villages.ts';

// Only reports: Node still prints the error and exits, as without this line.
process.on('uncaughtExceptionMonitor', ({ message, stack }) => logLine({ event: 'error', message, stack }));

/** 0 asks the system for a free port; the `start` line of the log says which one. */
const PORT = Number(process.env.PORT || 8787);
/** Without it, the server listens on every network interface. */
const LISTEN_HOST = process.env.LISTEN_HOST || undefined;

/** Where the games of the rooms that fail are saved. */
const RECORDINGS_DIR = resolve(process.env.RECORDINGS_DIR || resolve(import.meta.dirname, '../../../recordings'));
/** Behind a proxy, the header where it writes the address of the player, and where the proxy itself connects from. */
const { ADDRESS_HEADER = '', PROXY_ADDRESSES = '' } = process.env;
/** Where else the game is hosted, if the page does not come from this server. */
const ALLOWED_ORIGINS = parseOrigins(process.env.ALLOWED_ORIGINS ?? '');
/** Where people find the game. What a visitor says in its request is never believed for this. */
const PUBLIC_ORIGIN = parseSite(process.env.PUBLIC_ORIGIN ?? '');
/** A client that never answers must not hold up a deploy. */
const STOP_LIMIT_MS = 2000;

/** Where the villages of the groups are kept. Without it they last as long as their rooms. */
const villages = villagesIn(process.env.VILLAGES_DIR ? resolve(process.env.VILLAGES_DIR) : '', logLine);

const manager = new RoomManager(Date.now, logLine, recordingSaver(RECORDINGS_DIR, codeVersion(), logLine), villages);
const server = createGameServer(manager, resolve(import.meta.dirname, '../../client/dist'), {
  addressOf: addressReader(ADDRESS_HEADER, PROXY_ADDRESSES, logLine),
  allowedOrigins: ALLOWED_ORIGINS,
  site: PUBLIC_ORIGIN,
});

startClock(() => {
  manager.step();
  if (manager.drained) stop();
});
setInterval(() => {
  manager.sweep();
  server.checkAlive();
}, 10_000);

let stopping = false;
/** Tells the players and ends the process, with whatever games there are. */
function stop(): void {
  if (stopping) return;
  stopping = true;
  manager.shutdown();
  logLine({ event: 'stop' });
  // Ends when the last connection has closed, and so has read the notice.
  server.wss.close(() => void villages.settled().then(() => process.exit(0)));
  setTimeout(() => process.exit(0), STOP_LIMIT_MS);
}
// Hosts use one or the other.
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
// Before a deploy: it ends by itself when the games there are have ended. SIGTERM does not wait for them.
process.on('SIGUSR2', () => manager.drain());

// ws forwards the errors of the HTTP server here, such as a port that is already taken.
server.wss.on('error', (error: NodeJS.ErrnoException) => {
  const message =
    error.code === 'EADDRINUSE' ? `port ${PORT} is already in use: choose another one with PORT` : error.message;
  logLine({ event: 'error', message });
  process.exit(1);
});
const { http } = server;
http.listen(PORT, LISTEN_HOST, () => logLine({ event: 'start', port: (http.address() as AddressInfo).port }));
