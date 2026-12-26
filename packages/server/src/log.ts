/** What the server reports. Tools read it: `start` carries the real port, and any `error` means a server fault. */
export type LogEvent =
  | { event: 'start'; port: number }
  /** The system asked the process to end. The players have been told. */
  | { event: 'stop' }
  | { event: 'room-created'; room: string }
  /** A connection took a seat; `resumed` when the player was already in the room. */
  | { event: 'join'; room: string; player: number; resumed: boolean }
  /** A connection left its seat. Unless the player chose to leave, they can still resume it for a while. */
  | { event: 'leave'; room: string; player: number }
  /** With `room`, only that room ended, and `recording` is the file to replay it with `pnpm repetir`. */
  | { event: 'error'; room?: string; message: string; stack?: string; recording?: string };

export type Log = (event: LogEvent) => void;

/** One JSON line per event on standard output. */
export const logLine: Log = (event) => console.log(JSON.stringify({ time: new Date().toISOString(), ...event }));
