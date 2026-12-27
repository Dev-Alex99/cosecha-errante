/** What the server uses of a WebSocket of `ws`. */
export interface Socket {
  /** Bytes accepted by `send` that the system has not taken yet. */
  readonly bufferedAmount: number;
  send(data: string | Uint8Array): void;
  ping(): void;
  close(): void;
  terminate(): void;
  removeAllListeners(event: string): void;
}

/** A connection as the rooms see it. */
export interface Client {
  /** Who is behind it, for the limits: see `addressKey`. */
  readonly address: string;
  write(data: string | Uint8Array): void;
  close(): void;
  /** How long the network takes to bring an answer. Null if there was none. */
  latency?(): Latency | null;
}

/** Round trips of one connection, in ms. */
export interface Latency {
  median: number;
  p95: number;
  /** How many were measured: one when it opens, and one every few seconds. */
  samples: number;
}

/** Of a connection that stays open for hours, only the last round trips count. */
export const MAX_SAMPLES = 1000;

/**
 * Bytes that may wait for a client that does not read. A game sends 12 kB per second, so by then they are seconds old:
 * the client gains more from coming back to its seat than from reading them.
 */
export const MAX_PENDING = 64 * 1024;

/** The only way to write to a socket, so that nobody can make the server keep what they do not read. */
export class Connection implements Client {
  readonly address: string;
  readonly #socket: Socket;
  readonly #roundTrips: number[] = [];
  /** When the call that has no answer yet was made. */
  #askedAt: number | null = null;

  constructor(socket: Socket, address: string) {
    this.#socket = socket;
    this.address = address;
  }

  /** It never throws: a client that cannot be written to loses its connection, and the others still get theirs. */
  write(data: string | Uint8Array): void {
    this.#put(data);
  }

  ping(): void {
    this.#askedAt ??= performance.now();
    this.#put(null);
  }

  /** The other side has answered a call. The network of the browser does it, however busy the page is. */
  answered(): void {
    if (this.#askedAt === null) return;
    this.#roundTrips.push(performance.now() - this.#askedAt);
    this.#askedAt = null;
    if (this.#roundTrips.length > MAX_SAMPLES) this.#roundTrips.shift();
  }

  latency(): Latency | null {
    const sorted = this.#roundTrips.toSorted((a, b) => a - b);
    const samples = sorted.length;
    if (samples === 0) return null;
    const at = (part: number): number => Math.round(sorted[Math.ceil(samples * part) - 1]);
    return { median: at(0.5), p95: at(0.95), samples };
  }

  /** Null is a ping. */
  #put(data: string | Uint8Array | null): void {
    const socket = this.#socket;
    if (socket.bufferedAmount + (data?.length ?? 1) > MAX_PENDING) {
      socket.terminate();
      return;
    }
    try {
      if (data === null) socket.ping();
      // oxlint-disable-next-line no-restricted-properties -- this is the function the rule sends everyone to
      else socket.send(data);
    } catch {
      socket.terminate();
    }
  }

  close(): void {
    // ws goes on delivering messages until the other side closes too, which a hostile client never does.
    this.#socket.removeAllListeners('message');
    this.#socket.close();
  }
}
