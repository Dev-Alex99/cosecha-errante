import { describe, expect, it } from 'vitest';
import { Phase } from '@ce/shared';
import type { LogEvent } from '../src/log.ts';
import { ABSENT_AFTER_MS, DRAIN_IDLE_MS, RoomManager } from '../src/rooms.ts';
import { Fake, INPUT, room, say, seatOf } from './people.ts';

describe('vaciar el servidor', () => {
  const draining = (n: number) => {
    const r = room(n);
    const wait = (ms: number): void => {
      for (let t = 0; t < ms; t += 1000) {
        r.clock.now += 1000;
        // Whoever plays sends something every tick.
        for (const c of r.players) if (!c.closed) r.m.onBinary(c, INPUT);
        r.m.step();
        r.m.sweep();
      }
    };
    return { ...r, wait };
  };

  it('no abre salas, pero las que hay siguen: se entra, se vuelve y se juega hasta el final', () => {
    const { m, players, code, world, wait } = draining(2);
    say(m, players[0], { t: 'start' });
    expect(m.drained).toBe(false);
    m.drain();
    const late = new Fake();
    say(m, late, { t: 'create', name: 'x' });
    expect(late.json).toEqual([{ t: 'error', reason: 'draining' }]);
    const friend = new Fake();
    say(m, friend, { t: 'join', name: 'x', code });
    expect(friend.last('welcome').id).toBe(2);
    m.onClose(players[1]);
    const back = new Fake();
    say(m, back, { t: 'resume', ...seatOf(players[1]) });
    expect(back.last('welcome').id).toBe(1);

    Object.assign(world(), { step: () => {} });
    wait(DRAIN_IDLE_MS * 3);
    expect(players[0].closed).toBe(false);
    // Only the game that has ended can be ended by asking for another.
    say(m, players[0], { t: 'restart' });
    expect(players[0].closed).toBe(false);
    expect(m.drained).toBe(false);
    for (const c of [players[0], friend, back]) say(m, c, { t: 'leave' });
    expect(m.drained).toBe(true);
  });

  it.each([Phase.Won, Phase.Lost])('en los resultados (%s), pedir otra partida la termina para todos', (phase) => {
    const { m, players, world } = draining(2);
    say(m, players[0], { t: 'start' });
    world().phase = phase;
    m.drain();
    say(m, players[1], { t: 'start' });
    expect(players[1].closed).toBe(false);
    say(m, players[1], { t: 'restart' });
    for (const c of players) expect(c.json.at(-1)).toEqual({ t: 'error', reason: 'restarting' });
    expect(m.drained).toBe(true);
  });

  it('sin vaciar, pedir otra partida la empieza', () => {
    const { m, players, world } = draining(1);
    say(m, players[0], { t: 'start' });
    world().phase = Phase.Won;
    say(m, players[0], { t: 'restart' });
    expect(world().phase).toBe(Phase.Playing);
  });

  it.each<[string, (r: ReturnType<typeof draining>) => void]>([
    ['sin empezar', () => {}],
    [
      'en los resultados',
      ({ m, players, world }) => {
        say(m, players[0], { t: 'start' });
        world().phase = Phase.Lost;
      },
    ],
  ])('una sala %s no retiene al servidor para siempre', (_, prepare) => {
    const r = draining(1);
    prepare(r);
    // However long they had been there before, they get the same time.
    r.wait(DRAIN_IDLE_MS * 2);
    expect(r.players[0].closed).toBe(false);
    r.m.drain();
    r.wait(DRAIN_IDLE_MS - 1000);
    r.m.drain();
    expect(r.players[0].closed).toBe(false);
    r.wait(1000);
    expect(r.players[0].json.at(-1)).toEqual({ t: 'error', reason: 'restarting' });
    expect(r.m.drained).toBe(true);
  });

  it('una partida con todas las pestañas ocultas tampoco, y el tiempo cuenta desde que se ocultó la última', () => {
    const { clock, m, players, wait } = draining(1);
    say(m, players[0], { t: 'start' });
    m.drain();
    wait(DRAIN_IDLE_MS);
    const hide = (ms: number): void => {
      clock.now += ms;
      m.step();
      m.sweep();
    };
    hide(ABSENT_AFTER_MS);
    hide(DRAIN_IDLE_MS - ABSENT_AFTER_MS - 1000);
    expect(players[0].closed).toBe(false);
    hide(1000);
    expect(players[0].last('error').reason).toBe('restarting');
  });

  it('sin que nadie lo pida, un servidor sin salas sigue esperando', () => {
    const m = new RoomManager();
    expect(m.drained).toBe(false);
    m.drain();
    expect(m.drained).toBe(true);
  });

  it('lo dice una vez en el registro, con las salas que quedan', () => {
    const log: LogEvent[] = [];
    const m = new RoomManager(
      () => 0,
      (e) => log.push(e),
    );
    say(m, new Fake(), { t: 'create', name: 'Ana' });
    log.length = 0;
    m.drain();
    m.drain();
    expect(log).toEqual([{ event: 'drain', rooms: 1 }]);
  });
});
