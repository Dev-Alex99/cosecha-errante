import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { createGameServer } from './http.ts';
import { logLine } from './log.ts';
import { codeVersion, recordingSaver } from './recordings.ts';
import { RoomManager, startClock } from './rooms.ts';

// Only reports: Node still prints the error and exits, as without this line.
process.on('uncaughtExceptionMonitor', ({ message, stack }) => logLine({ event: 'error', message, stack }));

/** 0 asks the system for a free port; the `start` line of the log says which one. */
const PORT = Number(process.env.PORT || 8787);
/** Without it, the server listens on every network interface. */
const LISTEN_HOST = process.env.LISTEN_HOST || undefined;

/** Where the games of the rooms that fail are saved. */
const RECORDINGS_DIR = resolve(process.env.RECORDINGS_DIR || resolve(import.meta.dirname, '../../../recordings'));

const manager = new RoomManager(Date.now, logLine, recordingSaver(RECORDINGS_DIR, codeVersion(), logLine));
const server = createGameServer(manager, resolve(import.meta.dirname, '../../client/dist'));

startClock(() => manager.step());
setInterval(() => {
  manager.sweep();
  server.checkAlive();
}, 10_000);

// ws forwards the errors of the HTTP server here, such as a port that is already taken.
server.wss.on('error', (error: NodeJS.ErrnoException) => {
  const message =
    error.code === 'EADDRINUSE' ? `port ${PORT} is already in use: choose another one with PORT` : error.message;
  logLine({ event: 'error', message });
  process.exit(1);
});
const { http } = server;
http.listen(PORT, LISTEN_HOST, () => logLine({ event: 'start', port: (http.address() as AddressInfo).port }));
