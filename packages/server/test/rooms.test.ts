import { describe, expect, it } from 'vitest';
import {
  Biome,
  RUINS,
  USUAL_SEEDS,
  Difficulty,
  Guest,
  PROTOCOL_VERSION,
  Upgrade,
  encodeInput,
  type GameHost,
  type ServerMessage,
  storeOf,
} from '@ce/shared';
import type { LogEvent } from '../src/log.ts';
import { Connection, type Client } from '../src/connection.ts';
import { RoomManager } from '../src/rooms.ts';
import { room } from './people.ts';

class Fake implements Client {
  json: ServerMessage[] = [];
  binary = 0;
  closed = false;
  readonly address: string;
  constructor(address = '10.0.0.1') {
    this.address = address;
  }
  write(d: string | Uint8Array): void {
    if (typeof d === 'string') this.json.push(JSON.parse(d));
    else this.binary++;
  }
  close(): void {
    this.closed = true;
  }
  last<T extends ServerMessage['t']>(t: T): Extract<ServerMessage, { t: T }> {
    return this.json.findLast((m) => m.t === t) as Extract<ServerMessage, { t: T }>;
  }
}
const say = (m: RoomManager, c: Client, o: object): void => m.onText(c, JSON.stringify({ v: PROTOCOL_VERSION, ...o }));

describe('salas', () => {
  it('admite 4 jugadores y rechaza al quinto', () => {
    const m = new RoomManager();
    const all = Array.from({ length: 5 }, () => new Fake());
    say(m, all[0], { t: 'create', name: 'Ana' });
    const { code } = all[0].last('welcome');
    for (const c of all.slice(1)) say(m, c, { t: 'join', name: 'x', code: code.toLowerCase() });
    expect(all[3].last('roster').players).toHaveLength(4);
    expect(all[4].last('error').reason).toBe('full');
    m.step();
    m.step();
    expect(all.map((c) => c.binary)).toEqual([1, 1, 1, 1, 0]);
  });

  it('reconecta con su token y libera el asiento al expirar', () => {
    let now = 0;
    const m = new RoomManager(() => now);
    const a = new Fake(),
      b = new Fake(),
      c = new Fake();
    say(m, a, { t: 'create', name: 'Ana' });
    const { code, token, id } = a.last('welcome');
    say(m, a, { t: 'start' });
    m.onClose(a);
    now = 30_000;
    m.sweep();
    say(m, b, { t: 'resume', code, token });
    expect(b.last('welcome').id).toBe(id);
    m.onClose(b);
    now = 80_000;
    m.sweep();
    expect(m.rooms.size).toBe(0);
    say(m, c, { t: 'resume', code, token });
    expect(c.last('error').reason).toBe('not-found');
  });

  it('quien sale y vuelve encuentra lo suyo, y nadie se lo lleva diciendo que es suyo', () => {
    const { m, players, code, world } = room(4);
    say(m, players[0], { t: 'start' });
    m.step();
    const keys = players.map((c) => c.last('welcome').token);
    [40, 30, 20, 10].forEach((hp, id) => Object.assign(world().players.get(id)!, { hp }));
    const comes = (o: object): number => {
      const c = new Fake();
      say(m, c, { t: 'join', name: 'x', code, ...o });
      return world().players.get(c.last('welcome').id)!.hp;
    };
    for (const id of [1, 2, 3]) say(m, players[id], { t: 'leave' });
    expect(world().players.size).toBe(1);
    // They say which one it was, but not the key: they are as anybody else who comes in, and whoever left first goes first.
    expect(comes({ seat: 3 })).toBe(30);
    expect(comes({ seat: 3, token: 'x' })).toBe(20);
    for (const { id, client } of m.rooms.get(code)!.members.values()) if (id > 0) say(m, client!, { t: 'leave' });
    // The first of those seats was last of somebody else: its first key opens nothing.
    expect(comes({ token: keys[3] })).toBe(10);
    expect(comes({ token: keys[2] })).toBe(30);
  });

  it('salen dos y vuelven al revés: cada uno tiene su vida y sus mejoras', () => {
    const { m, players, code, world } = room(3);
    say(m, players[0], { t: 'start' });
    m.step();
    const [, a, b] = players;
    Object.assign(world().players.get(1)!, { hp: 30, upgrades: [Upgrade.Trial] });
    Object.assign(world().players.get(2)!, { hp: 60, upgrades: [] });
    for (const c of [a, b]) say(m, c, { t: 'leave' });
    const back = [b, a].map((c) => {
      const again = new Fake();
      say(m, again, { t: 'join', name: 'x', code, token: c.last('welcome').token });
      const { hp, upgrades } = world().players.get(again.last('welcome').id)!;
      return [hp, upgrades];
    });
    expect(back).toEqual([
      [60, []],
      [30, [Upgrade.Trial]],
    ]);
  });

  it('lo que pide un jugador cambia la partida, lo saben todos y sigue ahí al volver', () => {
    const m = new RoomManager();
    const [a, b, back] = [new Fake(), new Fake(), new Fake()];
    const steps = (): void => {
      for (let i = 0; i < 4; i++) m.step();
    };
    say(m, a, { t: 'create', name: 'Ana' });
    const { code } = a.last('welcome');
    say(m, b, { t: 'join', name: 'Bea', code });
    steps();
    const runs = (c: Fake): number => c.json.filter((j) => j.t === 'run').length;
    expect([runs(a), runs(b)]).toEqual([1, 1]);
    const { world } = m.rooms.get(code)!.host;
    for (const p of world.players.values()) p.offer = [Upgrade.Trial];
    say(m, b, { t: 'upgrade', upgrade: Upgrade.Trial });
    steps();
    const difficulty = Difficulty.Normal;
    const players = [
      {
        id: 0,
        upgrades: [],
        offer: [Upgrade.Trial],
        vote: null,
        road: null,
        ready: false,
        guest: Guest.Usual,
        hat: null,
      },
      {
        id: 1,
        upgrades: [Upgrade.Trial],
        offer: [],
        vote: null,
        road: null,
        ready: false,
        guest: Guest.Usual,
        hat: null,
      },
    ];
    const where = {
      stretch: 0,
      since: 1,
      biome: Biome.Forest,
      lands: expect.any(Array) as number[],
      roads: [],
      ahead: expect.any(Number) as number,
    };
    const run = {
      difficulty,
      ...where,
      leader: 0,
      sap: 0,
      iced: storeOf(0, 0, 0),
      dimmed: [],
      boons: [],
      choice: [],
      luck: false,
      resumes: false,
      seeds: USUAL_SEEDS,
      village: RUINS,
      tale: null,
      players,
    };
    for (const c of [a, b]) expect(c.last('run')).toEqual({ t: 'run', run });
    expect([runs(a), runs(b)]).toEqual([2, 2]);

    const { token } = b.last('welcome');
    m.onClose(b);
    say(m, back, { t: 'resume', code, token });
    steps();
    expect(back.last('run')).toEqual({ t: 'run', run });
    expect([runs(a), runs(back)]).toEqual([2, 1]);
  });

  it('la dificultad la cambia quien abrió la sala, y la ven todos, también quien entra tarde', () => {
    const m = new RoomManager();
    const [a, b, late] = [new Fake(), new Fake(), new Fake()];
    const choose = (c: Fake, difficulty: Difficulty): void => {
      say(m, c, { t: 'difficulty', difficulty });
      for (let i = 0; i < 2; i++) m.step();
    };
    const seen = (...all: Fake[]) => all.map((c) => [c.last('run').run.difficulty, c.last('run').run.leader]);
    say(m, a, { t: 'create', name: 'Ana' });
    const { code } = a.last('welcome');
    say(m, b, { t: 'join', name: 'Bea', code });
    choose(b, Difficulty.Hard);
    expect(seen(a, b)).toEqual([
      [Difficulty.Normal, 0],
      [Difficulty.Normal, 0],
    ]);
    // Whoever cannot is not thrown out for trying.
    expect(b.closed).toBe(false);
    choose(a, Difficulty.Hard);
    say(m, a, { t: 'start' });
    say(m, late, { t: 'join', name: 'Eva', code });
    choose(late, Difficulty.Normal);
    const hard = [Difficulty.Hard, 0];
    expect(seen(a, b, late)).toEqual([hard, hard, hard]);

    say(m, a, { t: 'leave' });
    for (let i = 0; i < 2; i++) m.step();
    const passed = [Difficulty.Hard, b.last('welcome').id];
    expect(seen(b, late)).toEqual([passed, passed]);
  });

  it('aguanta mensajes basura y limpia nombres', () => {
    const m = new RoomManager();
    const a = new Fake();
    for (const t of ['{', 'null', '42', '{"t":"nope"}']) m.onText(a, t);
    m.onBinary(a, new Uint8Array(3));
    expect(a.json.every((j) => j.t === 'error')).toBe(true);
    say(m, a, { t: 'create', name: '<b>\u0000Nombre larguísimo de verdad' });
    expect(a.last('roster').players[0].name).toBe('bNombre larguí');
  });

  it('responde a cada mensaje hostil sin lanzar, dentro y fuera de una sala', () => {
    const m = new RoomManager();
    const inside = new Fake(),
      outside = new Fake();
    say(m, inside, { t: 'create', name: 'Ana' });
    const evil = { toString: null, valueOf: null };
    const hostile = [
      { t: 'join', code: evil },
      { t: 'join', name: 'x', code: evil },
      { t: 'resume', code: evil, token: 'x' },
      { t: 'create', name: evil },
      { t: evil },
      { t: 'upgrade', upgrade: evil },
    ];
    for (const c of [inside, outside]) {
      c.json = [];
      for (const o of hostile) say(m, c, o);
      expect(c.json).toEqual(hostile.map(() => ({ t: 'error', reason: 'bad-request' })));
    }
    expect(m.rooms.size).toBe(1);
  });

  it('una sala que lanza se cierra y avisa a sus jugadores; las demás siguen', () => {
    const log: LogEvent[] = [];
    const m = new RoomManager(undefined, (e) => log.push(e));
    const a = new Fake(),
      b = new Fake(),
      other = new Fake();
    say(m, a, { t: 'create', name: 'Ana' });
    const { code, token } = a.last('welcome');
    say(m, b, { t: 'join', name: 'Bea', code });
    say(m, other, { t: 'create', name: 'Otra' });
    m.rooms.get(code)!.host.world.step = () => {
      throw new Error('broken content');
    };
    log.length = 0;
    m.step();
    m.step();

    expect(other.binary).toBe(1);
    expect([...m.rooms.keys()]).toEqual([other.last('welcome').code]);
    for (const c of [a, b]) {
      expect(c.json.at(-1)).toEqual({ t: 'error', reason: 'room-failed' });
      expect(c.closed).toBe(true);
      m.onClose(c);
    }
    expect(log).toEqual([
      { event: 'error', room: code, message: 'broken content', stack: expect.stringContaining('broken content') },
      { event: 'leave', room: code, player: 0, latency: null },
      { event: 'leave', room: code, player: 1, latency: null },
    ]);
    const back = new Fake();
    say(m, back, { t: 'resume', code, token });
    expect(back.last('error').reason).toBe('not-found');
  });

  it('si la sala lanza al atender a quien entra, también se le avisa', () => {
    const m = new RoomManager();
    const a = new Fake(),
      b = new Fake();
    say(m, a, { t: 'create', name: 'Ana' });
    const { code } = a.last('welcome');
    m.rooms.get(code)!.host.world.addPlayer = () => {
      throw new Error('broken content');
    };
    say(m, b, { t: 'join', name: 'Bea', code });
    expect(m.rooms.size).toBe(0);
    for (const c of [a, b]) expect(c.last('error').reason).toBe('room-failed');
  });

  const bytes = encodeInput({ seq: 1, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 });
  /** `a` is in the room, `gone` left it and `back` returns to the seat of `gone`. */
  type Act = (m: RoomManager, a: Client, back: Client, seat: { code: string; token: string }) => void;
  it.each<[keyof GameHost, Act]>([
    ['command', (m, a) => m.onText(a, '{"t":"start"}')],
    ['input', (m, a) => m.onBinary(a, bytes)],
    ['reconnect', (m, _, back, seat) => say(m, back, { t: 'resume', ...seat })],
    ['leave', (m) => m.sweep()],
  ])('si la partida lanza en %s, solo se cierra esa sala', (method, act) => {
    let now = 0;
    const m = new RoomManager(() => now);
    const [a, gone, back, other] = Array.from({ length: 4 }, () => new Fake());
    say(m, a, { t: 'create', name: 'Ana' });
    const { code } = a.last('welcome');
    say(m, gone, { t: 'join', name: 'Bea', code });
    say(m, other, { t: 'create', name: 'Otra' });
    m.onClose(gone);
    now = 60_000;
    Object.assign(m.rooms.get(code)!.host, {
      [method]: () => {
        throw new Error('broken content');
      },
    });
    act(m, a, back, { code, token: gone.last('welcome').token });
    expect([...m.rooms.keys()]).toEqual([other.last('welcome').code]);
    expect(a.last('error').reason).toBe('room-failed');
    expect(other.closed).toBe(false);
  });

  it('si la partida lanza cuando alguien pierde la conexión, se avisa a los que quedan', () => {
    const m = new RoomManager();
    const [a, b] = [new Fake(), new Fake()];
    say(m, a, { t: 'create', name: 'Ana' });
    const { code } = a.last('welcome');
    say(m, b, { t: 'join', name: 'Bea', code });
    m.rooms.get(code)!.host.setAbsent = () => {
      throw new Error('broken content');
    };
    m.onClose(b);
    expect(m.rooms.size).toBe(0);
    expect(a.last('error').reason).toBe('room-failed');
  });

  it('cierra la conexión de quien recibe un error', () => {
    const m = new RoomManager();
    const [a, b] = [new Fake(), new Fake()];
    m.onText(a, 'x');
    say(m, b, { t: 'join', name: 'Bea', code: 'NADA' });
    expect([a.closed, b.closed]).toEqual([true, true]);
  });

  it('una conexión en la que no se puede escribir se cierra sin afectar a los demás', () => {
    const m = new RoomManager();
    const [a, c] = [new Fake(), new Fake()];
    let cut = false;
    const broken = new Connection(
      {
        bufferedAmount: 0,
        send: () => {
          throw new Error('broken connection');
        },
        ping: () => {},
        close: () => {},
        terminate: () => (cut = true),
        removeAllListeners: () => {},
      },
      '10.0.0.2',
    );
    say(m, a, { t: 'create', name: 'Ana' });
    const { code } = a.last('welcome');
    say(m, broken, { t: 'join', name: 'Bea', code });
    say(m, c, { t: 'join', name: 'Cid', code });
    m.step();
    m.step();
    expect(cut).toBe(true);
    expect([a.binary, c.binary]).toEqual([1, 1]);
    m.onClose(a);
    expect(c.last('roster').players.map((p) => p.online)).toEqual([false, true, true]);

    m.rooms.get(code)!.host.world.step = () => {
      throw new Error('broken content');
    };
    m.step();
    expect(c.last('error').reason).toBe('room-failed');
  });

  it('registra cada entrada con su salida, también al cambiar de conexión', () => {
    const log: LogEvent[] = [];
    const m = new RoomManager(undefined, (e) => log.push(e));
    const a = new Fake(),
      b = new Fake();
    say(m, a, { t: 'create', name: 'Ana' });
    const { code, token } = a.last('welcome');
    const latency = { median: 95, p95: 140, samples: 60 };
    Object.assign(b, { latency: () => latency });
    say(m, b, { t: 'resume', code, token });
    m.onClose(a);
    m.onClose(b);
    expect(log).toEqual([
      { event: 'room-created', room: code },
      { event: 'join', room: code, player: 0, resumed: false },
      { event: 'leave', room: code, player: 0, latency: null },
      { event: 'join', room: code, player: 0, resumed: true },
      { event: 'leave', room: code, player: 0, latency },
    ]);
  });
});
