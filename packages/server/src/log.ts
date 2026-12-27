import type { Latency } from './connection.ts';

/** What the server reports. Tools read it: `start` carries the real port, and any `error` means a server fault. */
export type LogEvent =
  | { event: 'start'; port: number }
  /** The system asked the process to end. The players have been told. */
  | { event: 'stop' }
  /** From here on no rooms are opened, and the process ends when these have ended. */
  | { event: 'drain'; rooms: number }
  /** Something about how the server is set up that nobody would notice until it hurts. */
  | { event: 'warning'; message: string }
  | { event: 'room-created'; room: string }
  /** A connection took a seat; `resumed` when the player was already in the room. */
  | { event: 'join'; room: string; player: number; resumed: boolean }
  /**
   * A connection left its seat. Unless the player chose to leave, they can still resume it for a while. A player who came
   * back has one line per connection, each with its own `latency`; null is that it closed before it could be measured.
   */
  | { event: 'leave'; room: string; player: number; latency: Latency | null }
  /** With `room`, only that room ended, and `recording` is the file to replay it with `pnpm repetir`. */
  | { event: 'error'; room?: string; message: string; stack?: string; recording?: string };

export type Log = (event: LogEvent) => void;

/** One JSON line per event on standard output. */
export const logLine: Log = (event) => console.log(JSON.stringify({ time: new Date().toISOString(), ...event }));
