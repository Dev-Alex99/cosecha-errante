import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Phase,
  SEAT_GRACE_MS,
  Upgrade,
  decodeSnapshot,
  parseCommand,
  type ErrorReason,
  type GameHost,
  type ServerMessage,
} from '@ce/shared';
import { RemoteLink, gamesUrl, type Link } from '../src/net.ts';
import { keyTo, savedSeat } from '../src/seat.ts';
import { LocalLink } from '../src/solo.ts';

/** The browser's socket, handled by the test. `closed` only says that the client gave up on it. */
class Socket {
  static readonly OPEN = 1;
  static all: Socket[] = [];
  readyState = 0;
  binaryType = 'blob';
  sent: unknown[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string | ArrayBuffer }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor() {
    Socket.all.push(this);
  }
  send(data: string | Uint8Array): void {
    this.sent.push(typeof data === 'string' ? parseCommand(data) : 'input');
  }
  close(): void {
    this.closed = true;
  }
  open(): void {
    this.readyState = 1;
    this.onopen?.();
  }
  say(m: ServerMessage): void {
    this.onmessage?.({ data: JSON.stringify(m) });
  }
  welcome(): void {
    this.open();
    this.say({ t: 'welcome', id: 2, code: 'ABCD', token: 'f00d', snapshotEvery: 2 });
  }
  snapshot(): void {
    this.onmessage?.({ data: new ArrayBuffer(8) });
  }
  drop(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}
const last = (): Socket => Socket.all.at(-1)!;
const RESUME = { t: 'resume', code: 'ABCD', token: 'f00d' } as const;

let stored: Map<string, string>;
let statuses: string[];
beforeEach(() => {
  vi.useFakeTimers();
  Socket.all = [];
  stored = new Map();
  statuses = [];
  vi.stubGlobal('WebSocket', Socket);
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function link(first: Parameters<RemoteLink['open']>[0] = { t: 'create', name: 'Ana' }): RemoteLink {
  const l = new RemoteLink('ws://juego/ws');
  l.onStatus = (s) => statuses.push(s);
  l.open(first);
  return l;
}

it('lo que dice el servidor llega entero al juego', () => {
  const l = link();
  const messages = vi.fn<Link['onMessage']>(),
    snapshots = vi.fn<Link['onSnapshot']>();
  l.onMessage = messages;
  l.onSnapshot = snapshots;
  last().welcome();
  last().snapshot();
  expect(last().binaryType).toBe('arraybuffer');
  expect(messages.mock.calls).toEqual([[expect.objectContaining({ t: 'welcome', id: 2 })]]);
  expect(snapshots.mock.calls).toEqual([[new Uint8Array(8)]]);
});

describe('red muda', () => {
  it('a los 3 s sin recibir nada abandona la conexión y vuelve a su asiento', () => {
    link();
    const mute = last();
    mute.welcome();
    for (let i = 0; i < 100; i++) {
      vi.advanceTimersByTime(66);
      mute.snapshot();
    }
    vi.advanceTimersByTime(2900);
    expect(statuses).toEqual(['open']);
    vi.advanceTimersByTime(100);
    expect(statuses).toEqual(['open', 'reconnecting']);
    expect(mute.closed).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(Socket.all).toHaveLength(2);
    last().welcome();
    expect(last().sent).toEqual([RESUME]);
    expect(statuses).toEqual(['open', 'reconnecting', 'open']);
  });

  it('lo que llegue tarde por la conexión abandonada no cuenta', () => {
    const l = link();
    const mute = last();
    mute.welcome();
    vi.advanceTimersByTime(4000);
    last().welcome();
    const messages = vi.fn<() => void>();
    l.onMessage = l.onSnapshot = messages;
    mute.say({ t: 'error', reason: 'replaced' });
    mute.snapshot();
    mute.drop();
    expect(messages).not.toHaveBeenCalled();
    expect(Socket.all).toHaveLength(2);
  });

  it('una conexión que nunca se abre tampoco lo deja esperando', () => {
    link();
    last().welcome();
    last().drop();
    vi.advanceTimersByTime(12_000);
    expect(Socket.all.length).toBeGreaterThanOrEqual(3);
  });
});

describe('reintentos', () => {
  it.each(['se rechaza', 'no contesta'])(
    'si la red %s, sigue probando mientras dure el asiento y luego lo dice',
    (how) => {
      link();
      last().welcome();
      last().drop();
      let gaveUpAt = 0;
      let longestWait = 0,
        seen = 1,
        since = 0;
      for (let ms = 0; ms < 120_000 && !gaveUpAt; ms += 100) {
        vi.advanceTimersByTime(100);
        if (Socket.all.length > seen) {
          seen = Socket.all.length;
          longestWait = Math.max(longestWait, ms - since);
          since = ms;
          if (how === 'se rechaza') last().drop();
        }
        if (statuses.at(-1) === 'lost') gaveUpAt = ms;
      }
      expect(gaveUpAt).toBeGreaterThan(SEAT_GRACE_MS);
      expect(gaveUpAt).toBeLessThan(2 * SEAT_GRACE_MS);
      expect(longestWait).toBeLessThan(8000);
      const { length } = Socket.all;
      vi.advanceTimersByTime(60_000);
      expect(Socket.all).toHaveLength(length);
    },
  );

  it('cada vuelta empieza la cuenta de cero: un segundo corte, mucho después, se reintenta igual', () => {
    link();
    last().welcome();
    // The first cut takes several tries, so that the wait between them has grown.
    last().drop();
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(2000);
      last().drop();
    }
    vi.advanceTimersByTime(2000);
    last().welcome();
    for (let ms = 0; ms < 200_000; ms += 1000) {
      vi.advanceTimersByTime(1000);
      last().snapshot();
    }
    const { length } = Socket.all;
    last().drop();
    expect(statuses.at(-1)).toBe('reconnecting');
    vi.advanceTimersByTime(500);
    expect(Socket.all).toHaveLength(length + 1);
  });

  it('sin asiento al que volver no reintenta', () => {
    link({ t: 'join', name: 'Ana', code: 'ABCD' });
    last().drop();
    expect(statuses).toEqual(['lost']);
    vi.advanceTimersByTime(60_000);
    expect(Socket.all).toHaveLength(1);
  });

  it('tras un error del servidor no reintenta', () => {
    link();
    last().welcome();
    last().say({ t: 'error', reason: 'replaced' });
    last().drop();
    vi.advanceTimersByTime(60_000);
    expect(Socket.all).toHaveLength(1);
    expect(statuses).toEqual(['open']);
  });
});

describe('asiento guardado', () => {
  it('sobrevive a una recarga y sirve para volver', () => {
    link();
    last().welcome();
    expect(savedSeat()).toEqual({ code: 'ABCD', token: 'f00d' });
    link({ t: 'resume', ...savedSeat()! });
    last().drop();
    vi.advanceTimersByTime(1000);
    last().open();
    expect(last().sent).toEqual([RESUME]);
  });

  it.each<[ErrorReason, boolean]>([
    ['not-found', false],
    ['room-failed', false],
    ['restarting', false],
    // Reloading is what the notice asks for, and the seat is still there.
    ['outdated', true],
    ['replaced', true],
    ['too-many-tries', true],
  ])('tras %s, ¿se conserva? %s', (reason, kept) => {
    link();
    last().welcome();
    last().say({ t: 'error', reason });
    expect(savedSeat() !== null).toBe(kept);
  });

  it('quien sale de una sala guarda la llave de lo que dejó en ella, y solo en ella', async () => {
    expect(keyTo('ABCD')).toBeUndefined();
    const l = link();
    last().welcome();
    expect(keyTo('ABCD')).toBeUndefined();
    void l.leave();
    await vi.advanceTimersByTimeAsync(500);
    expect([keyTo('ABCD'), keyTo('ZZZZ')]).toEqual(['f00d', undefined]);
    // Once more there is nothing to forget, and it is still there.
    await l.leave();
    expect(keyTo('ABCD')).toBe('f00d');
  });

  it('salir lo olvida, avisa al servidor y no espera más de medio segundo', async () => {
    const l = link();
    const ws = last();
    ws.welcome();
    let left = false;
    void l.leave().then(() => (left = true));
    expect(ws.sent.at(-1)).toEqual({ t: 'leave' });
    expect(savedSeat()).toBeNull();
    await vi.advanceTimersByTimeAsync(500);
    expect(left).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(Socket.all).toHaveLength(1);
  });

  it('salir espera a que el servidor cierre, y nada si no había conexión', async () => {
    const left = vi.fn<() => void>();
    const l = link();
    last().welcome();
    void l.leave().then(left);
    await vi.advanceTimersByTimeAsync(0);
    expect(left).not.toHaveBeenCalled();
    last().drop();
    await vi.advanceTimersByTimeAsync(0);
    expect(left).toHaveBeenCalledTimes(1);
    void link().leave().then(left);
    await vi.advanceTimersByTimeAsync(0);
    expect(left).toHaveBeenCalledTimes(2);
  });
});

describe('dirección de las partidas', () => {
  it.each([
    ['http://juego:8787/', undefined, 'ws://juego:8787/ws'],
    ['https://juego/?sala=ABCD', undefined, 'wss://juego/ws'],
    ['https://sitio/juegos/cosecha/?sala=ABCD', undefined, 'wss://sitio/juegos/cosecha/ws'],
    ['https://sitio/cosecha/index.html#x', '', 'wss://sitio/cosecha/ws'],
    ['https://sitio/cosecha/', 'https://partidas', 'wss://partidas/ws'],
    ['https://sitio/cosecha/', 'https://partidas/cosecha', 'wss://partidas/cosecha/ws'],
    ['https://sitio/cosecha/', 'wss://partidas:8787/cosecha/', 'wss://partidas:8787/cosecha/ws'],
    ['http://sitio/', 'http://partidas', 'ws://partidas/ws'],
  ])('desde %s con VITE_SERVIDOR=%s es %s', (page, server, expected) => {
    expect(gamesUrl(page, server)).toBe(expected);
  });
});

describe('en solitario', () => {
  it('las órdenes pasan la misma validación que en el servidor, y la partida responde igual', () => {
    const l = new LocalLink();
    const got: string[] = [];
    let phase = -1;
    l.onMessage = (m) => got.push(m.t === 'run' ? JSON.stringify(m.run.players[0].upgrades) : m.t);
    l.onSnapshot = (data) => {
      got.push('snapshot');
      phase = decodeSnapshot(data).phase;
    };
    l.open('Ana');
    l.update(0.034);
    expect(got).toEqual(['welcome', 'roster', '[]', 'snapshot']);
    expect(phase).toBe(Phase.Lobby);

    const { world } = (l as unknown as { host: GameHost }).host;
    // An id that does not exist, even on offer, stops at the check.
    world.players.get(0)!.offer = [Upgrade.Trial, 254 as never];
    l.send({ t: 'upgrade', upgrade: 254 as never });
    l.send({ t: 'start' });
    got.length = 0;
    l.update(0.034);
    // There is an offer, and nothing taken.
    expect(got).toEqual(['[]', 'snapshot']);
    expect(phase).toBe(Phase.Playing);
    l.send({ t: 'upgrade', upgrade: Upgrade.Trial });
    l.update(0.034);
    expect(got).toEqual(['[]', 'snapshot', `[${Upgrade.Trial}]`, 'snapshot']);
  });
});
