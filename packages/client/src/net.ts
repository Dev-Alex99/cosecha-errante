import {
  DT,
  GameHost,
  SEAT_GRACE_MS,
  decodeInput,
  encodeCommand,
  encodeInput,
  isGameCommand,
  parseCommand,
  type ClientMessage,
  type ErrorReason,
  type PlayerInput,
  type ServerMessage,
  type World,
} from '@ce/shared';

export interface Seat {
  code: string;
  token: string;
}

export interface Link {
  /** Whether the game stops when this player stops: only if there is nobody else. */
  readonly waits: boolean;
  onMessage: (m: ServerMessage) => void;
  onSnapshot: (data: Uint8Array) => void;
  onStatus: (s: 'open' | 'reconnecting' | 'lost') => void;
  sendInput(i: PlayerInput): void;
  send(m: ClientMessage): void;
  /** Solo hace algo en modo local, donde la partida corre dentro de la página. */
  update(dt: number): void;
  /** Gives the seat up. Resolves once the server knows, or when it is not worth waiting any longer. */
  leave(): Promise<void>;
}

const noop = (): void => {};

/** Modo solo: la misma partida autoritativa, sin servidor. */
export class LocalLink implements Link {
  readonly waits = true;
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  private readonly host = new GameHost(1, () => (Math.random() * 2 ** 32) >>> 0);
  private acc = 0;
  /** Changes the game before each tick: see `tourOf`. */
  guide: ((world: World) => void) | null = null;

  open(name: string): void {
    const id = this.host.join()!;
    this.onMessage({ t: 'welcome', id, code: '', token: '', snapshotEvery: 1 });
    this.onMessage({ t: 'roster', players: [{ id, name, online: true }] });
  }
  sendInput(i: PlayerInput): void {
    this.host.input(0, decodeInput(encodeInput(i))!);
  }
  send(m: ClientMessage): void {
    // Through the same check as on the server, so that what works alone also works there.
    const command = parseCommand(encodeCommand(m));
    if (command && command !== 'outdated' && isGameCommand(command)) this.host.command(0, command);
  }
  update(dt: number): void {
    this.acc = Math.min(this.acc + dt, DT * 5);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.guide?.(this.host.world);
      const out = this.host.step()?.get(0);
      if (!out) continue;
      if (out.run) this.onMessage({ t: 'run', run: out.run });
      this.onSnapshot(out.snapshot);
    }
  }
  async leave(): Promise<void> {}
}

/** Of this tab only: another tab is another player. It survives a reload, which is what it is for. */
const SEAT_KEY = 'ce:seat';

export function savedSeat(): Seat | null {
  const [code, token] = (sessionStorage.getItem(SEAT_KEY) ?? '').split(' ');
  return token ? { code, token } : null;
}

/** Errors after which there is no seat to return to. */
const SEAT_IS_GONE = new Set<ErrorReason>(['not-found', 'room-failed', 'restarting']);

/** Snapshots arrive 15 times per second in every phase: this long without one, the network is gone. */
const SILENCE_MS = 3000;
/** Opening a connection takes several round trips, so it gets more time. */
const CONNECT_MS = 5000;
const FIRST_RETRY_MS = 400;
const MAX_RETRY_MS = 2000;
/** The server can take up to 30 s to notice a mute network and free the seat, on top of the time it keeps it. */
const GIVE_UP_MS = SEAT_GRACE_MS + 30_000;
const LEAVE_MS = 500;

/**
 * Where the games are: on the server that gave the page, in its same folder, or in `server` if the build fixed another one
 * with VITE_SERVIDOR.
 */
export function gamesUrl(page: string, server?: string): string {
  const url = new URL('ws', server ? server.replace(/\/*$/, '/') : page);
  url.protocol = url.protocol.replace('http', 'ws');
  return url.href;
}

export class RemoteLink implements Link {
  readonly waits = false;
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  private ws: WebSocket | null = null;
  private seat: Seat | null = null;
  /** The only thing waited for: a message that proves the connection is alive, or the next try. */
  private timer: ReturnType<typeof setTimeout> | undefined;
  private tries = 0;
  private lostAt: number | null = null;
  /** Hasta la bienvenida no se envían inputs: llevarían la numeración de la conexión anterior. */
  private ready = false;
  private readonly url: string;

  constructor(url: string) {
    this.url = url;
  }

  open(first: ClientMessage): void {
    if (first.t === 'resume') this.seat = { code: first.code, token: first.token };
    const ws = new WebSocket(this.url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.expectMessage(CONNECT_MS);
    ws.onopen = () => ws.send(encodeCommand(first));
    ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) => {
      if (typeof e.data === 'string') this.receive(JSON.parse(e.data) as ServerMessage);
      else this.onSnapshot(new Uint8Array(e.data));
      if (this.ready) this.expectMessage(SILENCE_MS);
    };
    ws.onclose = () => this.retry();
  }

  private receive(m: ServerMessage): void {
    if (m.t === 'welcome') {
      this.seat = { code: m.code, token: m.token };
      sessionStorage.setItem(SEAT_KEY, `${m.code} ${m.token}`);
      this.tries = 0;
      this.lostAt = null;
      this.ready = true;
      this.onStatus('open');
    } else if (m.t === 'error') {
      if (SEAT_IS_GONE.has(m.reason)) sessionStorage.removeItem(SEAT_KEY);
      this.abandon();
    }
    this.onMessage(m);
  }

  private expectMessage(ms: number): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.retry(), ms);
  }

  /** A socket on a mute network can take minutes to close: from here on, nothing it says counts. */
  private abandon(): void {
    clearTimeout(this.timer);
    this.ready = false;
    if (!this.ws) return;
    this.ws.onopen = this.ws.onmessage = this.ws.onclose = null;
    this.ws.close();
    this.ws = null;
  }

  private retry(): void {
    this.abandon();
    const now = performance.now();
    this.lostAt ??= now;
    const { seat } = this;
    if (!seat || now - this.lostAt > GIVE_UP_MS) {
      this.onStatus('lost');
      return;
    }
    this.onStatus('reconnecting');
    this.timer = setTimeout(
      () => this.open({ t: 'resume', ...seat }),
      Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** this.tries++),
    );
  }

  sendInput(i: PlayerInput): void {
    if (this.ready && this.ws?.readyState === WebSocket.OPEN) this.ws.send(encodeInput(i));
  }
  send(m: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(encodeCommand(m));
  }
  update(): void {}

  /** Lets the server know at once that the player is away. If the page comes back to life, it returns to the seat. */
  disconnect(): void {
    this.ws?.close();
  }

  async leave(): Promise<void> {
    sessionStorage.removeItem(SEAT_KEY);
    const { ws, ready } = this;
    if (ready) this.send({ t: 'leave' });
    this.abandon();
    if (!ws || !ready) return;
    await new Promise<void>((resolve) => {
      ws.onclose = () => resolve();
      setTimeout(resolve, LEAVE_MS);
    });
  }
}
