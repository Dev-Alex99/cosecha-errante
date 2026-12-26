import {
  DT,
  GameHost,
  decodeInput,
  encodeInput,
  type ClientMessage,
  type PlayerInput,
  type ServerMessage,
} from '@ce/shared';

export interface Link {
  onMessage: (m: ServerMessage) => void;
  onSnapshot: (data: Uint8Array) => void;
  onStatus: (s: 'open' | 'reconnecting' | 'lost') => void;
  sendInput(i: PlayerInput): void;
  send(m: ClientMessage): void;
  /** Solo hace algo en modo local, donde la partida corre dentro de la página. */
  update(dt: number): void;
  close(): void;
}

const noop = (): void => {};

/** Modo solo: la misma partida autoritativa, sin servidor. */
export class LocalLink implements Link {
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  private readonly host = new GameHost(1, () => (Math.random() * 2 ** 32) >>> 0);
  private acc = 0;

  open(name: string): void {
    const id = this.host.join()!;
    this.onMessage({ t: 'welcome', id, code: '', token: '', snapshotEvery: 1 });
    this.onMessage({ t: 'roster', players: [{ id, name, online: true }] });
  }
  sendInput(i: PlayerInput): void {
    this.host.input(0, decodeInput(encodeInput(i))!);
  }
  send(m: ClientMessage): void {
    if (m.t === 'start') this.host.start();
    else if (m.t === 'restart') this.host.restart();
  }
  update(dt: number): void {
    this.acc = Math.min(this.acc + dt, DT * 5);
    while (this.acc >= DT) {
      this.acc -= DT;
      const out = this.host.step()?.get(0);
      if (out) this.onSnapshot(out);
    }
  }
  close(): void {}
}

export class RemoteLink implements Link {
  onMessage: Link['onMessage'] = noop;
  onSnapshot: Link['onSnapshot'] = noop;
  onStatus: Link['onStatus'] = noop;
  private ws: WebSocket | null = null;
  private session: { code: string; token: string } | null = null;
  private tries = 0;
  private closed = false;
  /** Hasta la bienvenida no se envían inputs: llevarían la numeración de la conexión anterior. */
  private ready = false;

  open(first: ClientMessage): void {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    this.ready = false;
    ws.onopen = () => {
      ws.send(JSON.stringify(first));
      this.onStatus('open');
    };
    ws.onmessage = (e: MessageEvent<string | ArrayBuffer>) => {
      if (typeof e.data !== 'string') {
        this.onSnapshot(new Uint8Array(e.data));
        return;
      }
      const m = JSON.parse(e.data) as ServerMessage;
      if (m.t === 'welcome') {
        this.session = { code: m.code, token: m.token };
        this.tries = 0;
        this.ready = true;
      } else if (m.t === 'error') {
        this.closed = true;
        ws.close();
      }
      this.onMessage(m);
    };
    ws.onclose = () => {
      if (this.closed || this.ws !== ws) return;
      if (!this.session || this.tries >= 8) {
        this.onStatus('lost');
        return;
      }
      this.onStatus('reconnecting');
      const { code, token } = this.session;
      setTimeout(
        () => {
          if (!this.closed) this.open({ t: 'resume', code, token });
        },
        Math.min(5000, 400 * 2 ** this.tries++),
      );
    };
  }
  sendInput(i: PlayerInput): void {
    if (this.ready && this.ws?.readyState === WebSocket.OPEN) this.ws.send(encodeInput(i));
  }
  send(m: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }
  update(): void {}
  close(): void {
    this.closed = true;
    this.ws?.close();
  }
}
