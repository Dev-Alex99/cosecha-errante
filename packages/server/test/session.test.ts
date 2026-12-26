import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, SEAT_GRACE_MS, encodeInput, type ServerMessage } from '@ce/shared';
import type { Client } from '../src/connection.ts';
import { MAX_ROOMS_PER_ADDRESS, RateLimit, addressKey } from '../src/limits.ts';
import { ABSENT_AFTER_MS, EMPTY_LOBBY_MS, RoomManager } from '../src/rooms.ts';

class Fake implements Client {
  json: ServerMessage[] = [];
  closed = false;
  readonly address: string;
  constructor(address = '10.0.0.1') {
    this.address = address;
  }
  write(d: string | Uint8Array): void {
    if (typeof d === 'string') this.json.push(JSON.parse(d));
  }
  close(): void {
    this.closed = true;
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> {
    return this.json.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }>;
  }
}
const say = (m: RoomManager, c: Client, o: object): void => m.onText(c, JSON.stringify({ v: PROTOCOL_VERSION, ...o }));

/** A room with `n` players and a clock the test moves. */
function room(n: number) {
  const clock = { now: 0 };
  const m = new RoomManager(() => clock.now);
  const players = Array.from({ length: n }, () => new Fake());
  say(m, players[0], { t: 'create', name: 'Ana' });
  const { code } = players[0].last('welcome');
  for (const c of players.slice(1)) say(m, c, { t: 'join', name: 'x', code });
  return { clock, m, players, code, world: () => m.rooms.get(code)!.host.world };
}
const seatOf = (c: Fake): { code: string; token: string } => {
  const { code, token } = c.last('welcome');
  return { code, token };
};

describe('volver al asiento', () => {
  it('en una sala llena, quien recarga recupera su asiento aunque el servidor no haya visto cerrarse la conexión', () => {
    for (const noticed of [true, false]) {
      const { m, players, code, world } = room(4);
      say(m, players[0], { t: 'start' });
      Object.assign(world().players.get(3)!, { hp: 41 });
      if (noticed) m.onClose(players[3]);
      const stranger = new Fake(),
        back = new Fake();
      say(m, stranger, { t: 'join', name: 'x', code });
      expect(stranger.last('error').reason).toBe('full');
      say(m, back, { t: 'resume', ...seatOf(players[3]) });
      expect(back.last('welcome').id).toBe(3);
      if (!noticed) m.onClose(players[3]);
      expect(world().players.get(3)).toMatchObject({ hp: 41, absent: false });
      expect(back.last('roster').players.map((p) => p.online)).toEqual([true, true, true, true]);
    }
  });

  it('a la conexión que pierde el asiento se le dice, para que no pelee por él', () => {
    const { m, players } = room(1);
    const other = new Fake();
    say(m, other, { t: 'resume', ...seatOf(players[0]) });
    expect(players[0].last('error').reason).toBe('replaced');
    expect(players[0].closed).toBe(true);
  });

  it('quien pierde la conexión queda ausente mientras dura su asiento', () => {
    const { clock, m, players, world } = room(2);
    say(m, players[0], { t: 'start' });
    m.onClose(players[1]);
    expect(world().players.get(1)!.absent).toBe(true);
    clock.now = SEAT_GRACE_MS - 1;
    m.sweep();
    expect(world().players.has(1)).toBe(true);
    clock.now = SEAT_GRACE_MS;
    m.sweep();
    expect(world().players.has(1)).toBe(false);
  });
});

describe('sin inputs', () => {
  const step = encodeInput({ seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });

  it('a los 3 s queda ausente aunque su conexión siga abierta, y su siguiente input lo trae de vuelta', () => {
    const { clock, m, players, world } = room(2);
    say(m, players[0], { t: 'start' });
    const absent = (): boolean[] => [0, 1].map((id) => world().players.get(id)!.absent);
    for (; clock.now < ABSENT_AFTER_MS; clock.now += 100) {
      m.onBinary(players[0], step);
      m.step();
      expect(absent()).toEqual([false, false]);
    }
    m.onBinary(players[0], step);
    m.step();
    expect(absent()).toEqual([false, true]);
    m.onBinary(players[1], new Uint8Array(3));
    m.step();
    expect(absent()).toEqual([false, true]);
    m.onBinary(players[1], step);
    expect(absent()).toEqual([false, false]);
    expect(players[1].closed).toBe(false);
  });

  it('si se van todos la partida se para, pero la sala caduca igual', () => {
    const { clock, m, players, world } = room(2);
    say(m, players[0], { t: 'start' });
    m.step();
    for (const c of players) m.onClose(c);
    const { tick } = world();
    for (; clock.now < SEAT_GRACE_MS - 1000; clock.now += 1000) {
      m.step();
      m.sweep();
    }
    expect(world().tick).toBe(tick);
    clock.now = SEAT_GRACE_MS;
    m.sweep();
    expect(m.rooms.size).toBe(0);
  });
});

describe('salir', () => {
  it('libera el asiento al instante, también en una sala llena', () => {
    const { m, players, code, world } = room(4);
    say(m, players[0], { t: 'start' });
    say(m, players[2], { t: 'leave' });
    expect(players[2].closed).toBe(true);
    expect(world().players.has(2)).toBe(false);
    expect(players[0].last('roster').players.map((p) => p.id)).toEqual([0, 1, 3]);
    m.onClose(players[2]);
    const next = new Fake(),
      ghost = new Fake();
    say(m, next, { t: 'join', name: 'Eva', code });
    expect(next.last('welcome').id).toBe(2);
    say(m, ghost, { t: 'resume', ...seatOf(players[2]) });
    expect(ghost.last('error').reason).toBe('not-found');
  });

  it('el último que sale cierra la sala, aunque la partida esté en curso', () => {
    const { m, players } = room(2);
    say(m, players[0], { t: 'start' });
    say(m, players[0], { t: 'leave' });
    expect(m.rooms.size).toBe(1);
    say(m, players[1], { t: 'leave' });
    expect(m.rooms.size).toBe(0);
  });

  it('una sala sin empezar espera 15 s a quien recarga solo, y luego se borra', () => {
    const { clock, m, players } = room(1);
    m.onClose(players[0]);
    clock.now = EMPTY_LOBBY_MS - 1;
    m.sweep();
    const back = new Fake();
    say(m, back, { t: 'resume', ...seatOf(players[0]) });
    expect(back.last('welcome').id).toBe(0);
    m.onClose(back);
    clock.now += EMPTY_LOBBY_MS - 1;
    m.sweep();
    expect(m.rooms.size).toBe(1);
    clock.now += 1;
    m.sweep();
    expect(m.rooms.size).toBe(0);
  });

  it('en una sala sin empezar, si queda alguien conectado, el asiento del que se fue dura lo normal', () => {
    const { clock, m, players } = room(2);
    m.onClose(players[1]);
    clock.now = SEAT_GRACE_MS - 1;
    m.sweep();
    const back = new Fake();
    say(m, back, { t: 'resume', ...seatOf(players[1]) });
    expect(back.last('welcome').id).toBe(1);
  });

  it('las salas vacías que esperan siguen contando para el límite por dirección', () => {
    const clock = { now: 0 };
    const m = new RoomManager(() => clock.now);
    const create = (): Fake => {
      const c = new Fake();
      say(m, c, { t: 'create', name: 'x' });
      m.onClose(c);
      return c;
    };
    for (let i = 0; i < MAX_ROOMS_PER_ADDRESS; i++) create();
    clock.now = EMPTY_LOBBY_MS - 1;
    m.sweep();
    expect(create().last('error').reason).toBe('too-many-rooms');
    expect(m.rooms.size).toBe(MAX_ROOMS_PER_ADDRESS);
    clock.now = EMPTY_LOBBY_MS;
    m.sweep();
    expect(create().last('welcome')).toBeDefined();
  });
});

it('a un cliente de otra versión se le pide recargar, también al volver a su asiento', () => {
  const { m, players } = room(1);
  for (const o of [
    { t: 'create', name: 'x' },
    { t: 'resume', ...seatOf(players[0]) },
  ]) {
    const old = new Fake();
    m.onText(old, JSON.stringify(o));
    expect(old.json).toEqual([{ t: 'error', reason: 'outdated' }]);
    expect(old.closed).toBe(true);
  }
});

it('al apagarse avisa a todos los jugadores y no admite a nadie más', () => {
  const { m, players } = room(3);
  m.onClose(players[2]);
  m.shutdown();
  for (const c of players.slice(0, 2)) {
    expect(c.json.at(-1)).toEqual({ t: 'error', reason: 'restarting' });
    expect(c.closed).toBe(true);
    m.onClose(c);
  }
  expect(m.rooms.size).toBe(0);
  const late = new Fake();
  say(m, late, { t: 'create', name: 'x' });
  expect(late.json).toEqual([{ t: 'error', reason: 'restarting' }]);
});

describe('límites', () => {
  const step = encodeInput({ seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });

  it('jugar 10 minutos, con un reloj rápido y la ráfaga de un corte de 3 s, no llega al límite de mensajes', () => {
    const { clock, m, players } = room(1);
    say(m, players[0], { t: 'start' });
    for (let i = 0; i < 600 * 30.2; i++) {
      // Half way, 3 s of inputs arrive together.
      if (i < 9000 || i > 9090) clock.now = (i * 1000) / 30.2;
      m.onBinary(players[0], step);
    }
    expect(players[0].closed).toBe(false);
  });

  it.each<[string, (m: RoomManager, c: Client) => void]>([
    ['binarios', (m, c) => m.onBinary(c, step)],
    ['de texto', (m, c) => say(m, c, { t: 'start' })],
  ])('una avalancha de mensajes %s cierra solo esa conexión', (_, send) => {
    const { m, players } = room(2);
    let n = 0;
    while (!players[1].closed && n < 10_000) {
      send(m, players[1]);
      n++;
    }
    expect(n).toBeLessThan(500);
    expect(players[1].last('error').reason).toBe('too-many-tries');
    expect(players[0].closed).toBe(false);
  });

  it('una sola dirección no puede llenar el servidor de salas', () => {
    const m = new RoomManager(() => 0);
    const greedy = Array.from({ length: 200 }, () => new Fake());
    for (const c of greedy) {
      say(m, c, { t: 'create', name: 'x' });
      if (!c.closed) say(m, c, { t: 'start' });
      m.onClose(c);
    }
    expect(m.rooms.size).toBe(MAX_ROOMS_PER_ADDRESS);
    expect(greedy.at(-1)!.last('error').reason).toBe('too-many-rooms');
    const ana = new Fake('10.0.0.2');
    say(m, ana, { t: 'create', name: 'Ana' });
    expect(ana.last('welcome')).toBeDefined();
  });

  it('adivinar códigos se corta tras unos intentos, aunque se acierte, y se puede volver a probar al rato', () => {
    const { clock, m, code } = room(1);
    const reasons = Array.from({ length: 40 }, () => {
      const c = new Fake('10.0.0.9');
      say(m, c, { t: 'join', name: 'x', code: 'ZZZ0' });
      return c.last('error').reason;
    });
    const wrong = reasons.filter((r) => r === 'not-found').length;
    expect(wrong).toBeGreaterThanOrEqual(5);
    expect(wrong).toBeLessThanOrEqual(10);
    const right = new Fake('10.0.0.9');
    say(m, right, { t: 'join', name: 'x', code });
    expect(right.last('error').reason).toBe('too-many-tries');
    const friend = new Fake('10.0.0.3');
    say(m, friend, { t: 'join', name: 'x', code });
    expect(friend.last('welcome').id).toBe(1);

    clock.now = 60_000;
    m.sweep();
    const again = new Fake('10.0.0.9');
    say(m, again, { t: 'join', name: 'x', code });
    expect(again.last('welcome').id).toBe(2);
  });

  it('entrar bien no gasta intentos: una clase entera cabe detrás de la misma dirección', () => {
    const m = new RoomManager(() => 0);
    for (let i = 0; i < MAX_ROOMS_PER_ADDRESS; i++) {
      const host = new Fake();
      say(m, host, { t: 'create', name: 'x' });
      for (let k = 0; k < 3; k++) {
        const c = new Fake();
        say(m, c, { t: 'join', name: 'x', code: host.last('welcome').code });
        expect(c.last('welcome')).toBeDefined();
      }
    }
  });

  it('adivinar códigos no se perdona porque el servidor haga limpieza', () => {
    const { clock, m } = room(1);
    let wrong = 0;
    for (; clock.now < 60_000; clock.now += 1000) {
      const c = new Fake('10.0.0.9');
      say(m, c, { t: 'join', name: 'x', code: 'ZZZ0' });
      if (c.last('error').reason === 'not-found') wrong++;
      m.sweep();
    }
    expect(wrong).toBeLessThanOrEqual(20);
  });

  it('entrar y salir sin parar se corta, y al rato se puede volver', () => {
    const { clock, m, code } = room(1);
    const visit = (): boolean => {
      const c = new Fake('10.0.0.9');
      say(m, c, { t: 'join', name: 'x', code });
      say(m, c, { t: 'leave' });
      return c.last('welcome') !== undefined;
    };
    const visits = Array.from({ length: 200 }, visit).filter(Boolean).length;
    expect(visits).toBeGreaterThanOrEqual(40);
    expect(visits).toBeLessThanOrEqual(60);
    clock.now = 5000;
    expect(visit()).toBe(true);
  });

  it.each(['create', 'resume'])('repetir %s sin parar gasta el mismo límite que entrar', (t) => {
    const { m, players } = room(1);
    const answers = Array.from({ length: 200 }, () => {
      const c = new Fake('10.0.0.9');
      say(m, c, { t, name: 'x', ...seatOf(players[0]) });
      const refused: string | undefined = c.last('error')?.reason;
      // So that what stops it is not the limit of rooms.
      if (t === 'create') say(m, c, { t: 'leave' });
      return refused ?? 'in';
    });
    expect(answers.filter((answer) => answer === 'in').length).toBeLessThanOrEqual(60);
    expect(answers.at(-1)).toBe('too-many-tries');
  });

  it('quien ya está en una sala no la pierde por pedir otra', () => {
    const { m, players, world } = room(2);
    for (const t of ['create', 'join', 'resume']) say(m, players[1], { t, name: 'x', code: 'ZZZZ', token: 'x' });
    expect(players[1].closed).toBe(false);
    expect(m.rooms.size).toBe(1);
    expect(world().players.size).toBe(2);
  });

  it('hacer sitio para visitantes nuevos no perdona a quien está al límite', () => {
    const limit = new RateLimit<string>({ burst: 10, perSecond: 1 }, () => 0);
    for (let i = 0; i < 10; i++) limit.spend('insistente');
    for (let i = 0; i < 5000; i++) limit.spend(`otro ${i}`);
    expect(limit.reached('insistente')).toBe(true);
  });

  it('recordar a cada visitante no llena la memoria', () => {
    let now = 0;
    const limit = new RateLimit<number>({ burst: 10, perSecond: 1 }, () => now);
    for (let i = 0; i < 100_000; i++) {
      limit.spend(i);
      now += 10;
    }
    expect(limit.size).toBeLessThan(5000);
  });

  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['203.0.113.7:51234', '203.0.113.7'],
    ['[2001:db8:1:2::9]:51234', '2001:db8:1'],
    ['2001:0DB8:0001:2::9', '2001:db8:1'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    // Whoever rents a server can get a whole /48: each address in it is the same visitor.
    ['2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:db8:1'],
    ['2001:db8:1:3::9', '2001:db8:1'],
    ['2001:db8::9', '2001:db8:0'],
    ['::1', '0:0:0'],
  ])('%s cuenta como %s', (address, key) => {
    expect(addressKey(address)).toBe(key);
  });
});
