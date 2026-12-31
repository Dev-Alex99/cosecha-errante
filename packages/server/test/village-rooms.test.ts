import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Biome, Leg, Phase, RUINS, STOP, Upgrade, World, type Village } from '@ce/shared';
import { NEW_VILLAGES, WRONG_CODES } from '../src/limits.ts';
import type { LogEvent } from '../src/log.ts';
import { RoomManager } from '../src/rooms.ts';
import { NO_VILLAGES, villageCode, villagesIn } from '../src/villages.ts';
import { Fake, say } from './people.ts';
import { start } from './real-server.ts';

let dir = '';
let log: LogEvent[] = [];
const write = (event: LogEvent): void => void log.push(event);
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ce-villages-'));
  log = [];
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const RELIC: Village = { ...RUINS, relics: [Biome.Forest] };
const files = (): string[] => readdirSync(dir).toSorted();

/** A server with that folder, whose clock the test moves, and people who come to it. */
function open(villages = villagesIn(dir, write)) {
  const clock = { now: 1e12 };
  const m = new RoomManager(
    () => clock.now,
    write,
    () => undefined,
    villages,
  );
  const come = (order: object, address = '10.0.0.1'): Fake => {
    const one = new Fake(address);
    say(m, one, { name: 'Ana', ...order });
    return one;
  };
  const worldOf = (c: Fake): World => m.rooms.get(c.last('welcome').code)!.host.world;
  /** The journey of that room gets to the village. */
  const arrive = (c: Fake): string => {
    say(m, c, { t: 'start' });
    m.step();
    Object.assign(worldOf(c), { leg: Leg.Descent, day: 3, stretch: 0, clock: STOP.arrives - 1, enemies: [], food: 90 });
    worldOf(c).village = RELIC;
    m.step();
    return c.last('village').code;
  };
  return { clock, m, villages, come, worldOf, arrive };
}

describe('the village of a room', () => {
  it('has a code from the first time that the beast gets there, and with it the group goes on another day', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    expect(ana.last('village')).toBeUndefined();
    const beto = s.come({ t: 'join', code: ana.last('welcome').code });
    const code = s.arrive(ana);
    expect(villageCode(code)).toBe(code);
    expect(beto.last('village')).toEqual({ t: 'village', code, kept: true });
    s.worldOf(ana).players.get(1)!.upgrades = [Upgrade.HeavyPulp];
    say(s.m, beto, { t: 'leave' });
    say(s.m, ana, { t: 'leave' });
    expect(s.m.rooms.size).toBe(0);
    await s.villages.settled();

    // Another process, and only one of them, with what was theirs.
    const later = open();
    const again = later.come({ t: 'join', code: code.toLowerCase(), seat: 1, token: 'old' });
    expect(again.last('welcome')).toMatchObject({ id: 1 });
    expect(again.last('village').code).toBe(code);
    expect(later.worldOf(again).isResumed()).toBe(true);
    expect(later.worldOf(again)).toMatchObject({ stretch: 0, village: RELIC });
    say(later.m, again, { t: 'start' });
    expect(later.worldOf(again).players.get(1)!.upgrades).toEqual([Upgrade.HeavyPulp]);
  });

  it('whoever comes with its code while it is open goes to the same room', () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const code = s.arrive(ana);
    const beto = s.come({ t: 'join', code }, '10.0.0.2');
    expect(beto.last('welcome').code).toBe(ana.last('welcome').code);
    for (let i = 0; i < 2; i++) s.come({ t: 'join', code });
    expect(s.come({ t: 'join', code }).last('error').reason).toBe('full');
    expect(s.m.rooms.size).toBe(1);
  });

  it('whoever comes back before their seat is given up finds it, with what they had', () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const beto = s.come({ t: 'join', code: ana.last('welcome').code }, '10.0.0.2');
    const code = s.arrive(ana);
    const { id: seat, token } = beto.last('welcome');
    s.worldOf(ana).players.get(seat)!.upgrades = [Upgrade.HeavyPulp];
    // Nobody takes the seat of somebody who is there with only its number.
    const other = s.come({ t: 'join', code, seat, token: 'x' }, '10.0.0.3');
    expect(other.last('welcome').id).not.toBe(seat);
    s.m.onClose(beto);
    // Nor that of somebody who has just gone, with only the number.
    expect(s.come({ t: 'join', code, seat, token: 'x' }, '10.0.0.4').last('welcome').id).not.toBe(seat);
    const back = s.come({ t: 'join', code, seat, token, name: 'Beto' }, '10.0.0.2');
    expect(back.last('welcome').id).toBe(seat);
    expect(back.last('roster').players.find(({ id }) => id === seat)).toMatchObject({ name: 'Beto', online: true });
    expect(s.worldOf(ana).players.get(seat)).toMatchObject({ upgrades: [Upgrade.HeavyPulp], absent: false });
    expect(s.worldOf(ana).players.size).toBe(4);
  });

  it.each([
    ['from another tab', true],
    ['when the network went down and the server does not know yet', false],
  ])('its key opens a seat that somebody seems to have, %s', async (_, isThere) => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const beto = s.come({ t: 'join', code: ana.last('welcome').code });
    const code = s.arrive(ana);
    const { id: seat, token } = beto.last('welcome');
    s.worldOf(ana).players.get(seat)!.upgrades = [Upgrade.HeavyPulp];
    const again = s.come({ t: 'join', code, seat, token, name: 'Beto' });
    // What the browser keeps for another day is the same as before.
    expect(again.last('welcome')).toMatchObject({ id: seat, token });
    expect(s.worldOf(ana).players.size).toBe(2);
    expect([beto.last('error').reason, beto.closed]).toEqual(['replaced', true]);
    if (isThere) say(s.m, beto, { t: 'leave' });
    s.m.onClose(beto);
    expect(s.worldOf(ana).players.get(seat)).toMatchObject({ upgrades: [Upgrade.HeavyPulp], absent: false });
    s.m.shutdown();
    await s.villages.settled();
    const later = open(),
      back = later.come({ t: 'join', code, seat, token });
    expect(later.worldOf(back).players.get(seat)!.upgrades).toEqual([Upgrade.HeavyPulp]);
  });

  it('a village that is put back in the folder opens without restarting, and one that is deleted does not', async () => {
    const s = open(),
      code = s.arrive(s.come({ t: 'create' }));
    s.m.shutdown();
    await s.villages.settled();
    const file = join(dir, `${code}.json`),
      text = readFileSync(file, 'utf8');
    const later = open();
    rmSync(file);
    expect(later.come({ t: 'join', code }).last('error').reason).toBe('no-village');
    writeFileSync(file, text);
    expect(later.come({ t: 'join', code }).last('village').code).toBe(code);
  });

  it('also when it has just closed and is still being written', () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const code = s.arrive(ana);
    s.worldOf(ana).clock += 100;
    const { clock } = s.worldOf(ana);
    say(s.m, ana, { t: 'leave' });
    const back = s.come({ t: 'join', code });
    expect(s.worldOf(back).clock).toBe(clock);
  });

  it('an end of the server in the middle of the village loses nothing of it', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const code = s.arrive(ana);
    s.worldOf(ana).village = { ...RELIC, works: { 0: { level: 0, given: [2], relic: false } } };
    s.m.shutdown();
    await s.villages.settled();
    expect(villagesIn(dir, write).read(code)).toMatchObject({ village: { works: { 0: { given: [2] } } } });
  });

  it('when the journey ends, the village stays and the journey does not', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const code = s.arrive(ana);
    Object.assign(s.worldOf(ana), { leg: Leg.Road, phase: Phase.Lost });
    s.m.step();
    await s.villages.settled();
    expect(s.villages.read(code)).toEqual({ v: 1, village: RELIC, journey: null });
  });

  it('a room that fails leaves the last thing that was well', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const code = s.arrive(ana);
    await s.villages.settled();
    s.worldOf(ana).village = RUINS;
    vi.spyOn(World.prototype, 'step').mockImplementation(() => {
      throw new Error('broken');
    });
    s.m.step();
    expect(ana.last('error').reason).toBe('room-failed');
    await s.villages.settled();
    expect(s.villages.read(code)).toMatchObject({ village: RELIC });
    vi.restoreAllMocks();
    expect(s.come({ t: 'join', code }).last('welcome')).toBeDefined();
  });

  it('nothing is kept of whoever has not got to any village', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    say(s.m, ana, { t: 'start' });
    s.worldOf(ana).phase = Phase.Lost;
    s.m.step();
    say(s.m, ana, { t: 'leave' });
    await s.villages.settled();
    expect(files()).toEqual([]);
    expect(ana.last('village')).toBeUndefined();
  });

  it('tells the players when the last thing is not kept, and when it is again', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    s.arrive(ana);
    await s.villages.settled();
    const { code } = ana.last('village');
    mkdirSync(join(dir, `${code}.json.new`));
    s.worldOf(ana).village = { ...RELIC, works: { 0: { level: 1, given: [], relic: false } } };
    s.m.step();
    await s.villages.settled();
    expect(ana.last('village')).toEqual({ t: 'village', code, kept: false });
    rmSync(join(dir, `${code}.json.new`), { recursive: true });
    s.m.sweep();
    await s.villages.settled();
    expect(ana.last('village')).toEqual({ t: 'village', code, kept: true });
  });

  it('guessing codes stops soon, and says nothing else of a village that is not understood', () => {
    writeFileSync(join(dir, 'ABCDEFGH.json'), '{');
    const s = open();
    expect(s.come({ t: 'join', code: 'ABCDEFGH' }).last('error').reason).toBe('strange-village');
    const reasons = Array.from(
      { length: WRONG_CODES.burst + 1 },
      () => s.come({ t: 'join', code: 'ZZZZZZZZ' }).last('error').reason,
    );
    expect(reasons.slice(0, -1)).toEqual(Array(WRONG_CODES.burst).fill('no-village'));
    expect(reasons.at(-1)).toBe('too-many-tries');
    // Another visitor is not to blame.
    expect(s.come({ t: 'join', code: 'ZZZZZZZZ' }, '10.0.0.9').last('error').reason).toBe('no-village');
  });

  it('opening one has the limits of any new room', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const code = s.arrive(ana);
    say(s.m, ana, { t: 'leave' });
    for (let i = 0; i < 10; i++) s.come({ t: 'create' });
    expect(s.come({ t: 'join', code }).last('error').reason).toBe('too-many-rooms');
    s.m.drain();
    expect(s.come({ t: 'join', code }, '10.0.0.2').last('error').reason).toBe('draining');
  });

  it('a full server opens no village either', async () => {
    const s = open();
    const ana = s.come({ t: 'create' });
    const code = s.arrive(ana);
    say(s.m, ana, { t: 'leave' });
    for (let i = 0; i < 200; i++) s.come({ t: 'create' }, `10.0.1.${Math.floor(i / 10)}`);
    expect(s.m.rooms.size).toBe(200);
    expect(s.come({ t: 'join', code }).last('error').reason).toBe('busy');
  });

  it.each([
    ['nothing', RUINS, false],
    ['a relic', RELIC, true],
    ['a building', { ...RUINS, works: { 0: { level: 1, given: [], relic: false } } }, true],
  ])('a journey that is lost with %s in its village', async (_, village, isKept) => {
    const s = open();
    const ana = s.come({ t: 'create' });
    say(s.m, ana, { t: 'start' });
    s.m.step();
    s.worldOf(ana).village = village;
    s.worldOf(ana).hurtBeast(9999);
    s.m.step();
    s.m.step();
    expect(s.worldOf(ana).phase).toBe(Phase.Lost);
    await s.villages.settled();
    expect([files().length, ana.last('village')?.kept ?? false]).toEqual([Number(isKept), isKept]);
  });

  it('nobody fills the folder from one address', () => {
    const s = open();
    const rooms = Array.from({ length: NEW_VILLAGES.burst + 3 }, () => {
      const one = s.come({ t: 'create' });
      say(s.m, one, { t: 'start' });
      s.m.step();
      Object.assign(s.worldOf(one), { leg: Leg.Descent, clock: STOP.arrives - 1, enemies: [], village: RELIC });
      for (let i = 0; i < 100; i++) s.m.step();
      const late = s.come({ t: 'join', code: one.last('welcome').code });
      for (const c of [late, one]) say(s.m, c, { t: 'leave' });
      s.clock.now += 2000;
      return { told: one.json.filter(({ t }) => t === 'village'), late: late.last('village') };
    });
    const [kept, not] = [rooms.slice(0, NEW_VILLAGES.burst), rooms.slice(NEW_VILLAGES.burst)];
    expect(kept.every(({ late }) => late.kept && late.code !== '')).toBe(true);
    // Those who play know it, once, also whoever comes later, and so does whoever runs the server.
    const NOT = { t: 'village', code: '', kept: false };
    expect(not).toEqual(not.map(() => ({ told: [NOT], late: NOT })));
    const warned = log.flatMap((one) => (one.event === 'warning' ? one.message : []));
    expect(warned).toEqual(not.map(() => expect.stringContaining('too many new ones from its address')));
  });

  it('a room that had no place for its village gets it when there is', () => {
    const s = open();
    const [found, full] = [s.villages.found.bind(s.villages), vi.spyOn(s.villages, 'found').mockReturnValue(null)];
    const ana = s.come({ t: 'create' });
    expect(s.arrive(ana)).toBe('');
    for (let i = 0; i < 100; i++) s.m.step();
    expect(log.filter(({ event }) => event === 'warning')).toEqual([
      { event: 'warning', message: expect.stringContaining('there is no room for more') },
    ]);
    full.mockImplementation(found);
    s.worldOf(ana).village = { ...RELIC, works: { 0: { level: 1, given: [], relic: false } } };
    s.m.step();
    expect(ana.last('village')).toMatchObject({ code: expect.stringMatching(/^.{8}$/), kept: true });
  });

  it('a server that keeps none now does not say that there is none', () => {
    const s = open(NO_VILLAGES);
    for (let i = 0; i <= WRONG_CODES.burst; i++)
      expect(s.come({ t: 'join', code: 'ABCDEFGH' }).last('error').reason).toBe('villages-away');
  });

  it('without a folder everything else works the same', () => {
    const s = open(NO_VILLAGES);
    const ana = s.come({ t: 'create' });
    say(s.m, ana, { t: 'start' });
    s.m.step();
    Object.assign(s.worldOf(ana), { leg: Leg.Descent, clock: STOP.arrives - 1, enemies: [], village: RELIC });
    for (let i = 0; i < 10; i++) s.m.step();
    expect(s.worldOf(ana).leg).toBe(Leg.Village);
    expect([ana.closed, ana.last('village'), log.filter(({ event }) => event === 'error')]).toEqual([
      false,
      undefined,
      [],
    ]);
  });
});

it('the real server uses the folder it is told', async (t) => {
  writeFileSync(join(dir, 'ABCDEFGH.json.new'), 'half');
  const { next } = start(t, 0, [], { VILLAGES_DIR: dir });
  expect((await next()).event).toBe('start');
  expect(files()).toEqual([]);
});
