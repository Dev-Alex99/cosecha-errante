import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Biome, Leg, Phase, RUINS, STOP, Upgrade, World, type Saved, type Village } from '@ce/shared';
import { NEW_VILLAGES, WRONG_CODES } from '../src/limits.ts';
import type { LogEvent } from '../src/log.ts';
import { RoomManager } from '../src/rooms.ts';
import { FORGOTTEN_AFTER_MS, NO_VILLAGES, villageCode, villagesIn } from '../src/villages.ts';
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
const some = (relics = 1): Saved => ({
  v: 1,
  village: { ...RUINS, relics: Array.from({ length: relics }, () => Biome.Forest) },
  journey: null,
});
const files = (): string[] => readdirSync(dir).toSorted();
const errors = (): string[] => log.flatMap((one) => (one.event === 'error' ? one.message : []));

describe('the folder of the villages', () => {
  it('keeps each one in its file, and another process finds it', async () => {
    const villages = villagesIn(dir, write);
    const code = villages.found()!;
    expect(villageCode(code)).toBe(code);
    expect(villages.read(code)).toBe('missing');
    const done = vi.fn<(kept: boolean) => void>();
    villages.write(code, some(), done);
    // It counts from the moment it is asked for.
    expect(villages.read(code)).toEqual(some());
    await villages.settled();
    expect(done.mock.calls).toEqual([[true]]);
    expect(files()).toEqual([`${code}.json`]);
    expect(villagesIn(dir, write).read(code)).toEqual(some());
    expect(log).toEqual([]);
  });

  it('of several at once, the last one stays', async () => {
    const villages = villagesIn(dir, write),
      code = villages.found()!;
    for (let i = 1; i <= 5; i++) villages.write(code, some(i), () => {});
    await villages.settled();
    expect(villagesIn(dir, write).read(code)).toEqual(some(5));
  });

  it('a process that ends in the middle of a write leaves the one before', () => {
    writeFileSync(join(dir, 'ABCDEFGH.json'), JSON.stringify(some()));
    writeFileSync(join(dir, 'ABCDEFGH.json.new'), '{"v":1,"vill');
    writeFileSync(join(dir, 'mine.json.new'), 'x');
    expect(villagesIn(dir, write).read('ABCDEFGH')).toEqual(some());
    expect(files()).toEqual(['ABCDEFGH.json', 'mine.json.new']);
  });

  it('if it cannot write, it says so and tries again until it can', async () => {
    const villages = villagesIn(dir, write),
      code = villages.found()!,
      done = vi.fn<(kept: boolean) => void>();
    // As a disk that is full: nothing can be created there.
    mkdirSync(join(dir, `${code}.json.new`));
    villages.write(code, some(), done);
    await villages.settled();
    expect([done.mock.calls, errors()]).toEqual([[[false]], [expect.stringContaining('a village was not written')]]);
    expect(villages.read(code)).toEqual(some());
    rmSync(join(dir, `${code}.json.new`), { recursive: true });
    villages.sweep();
    await villages.settled();
    expect(done.mock.calls).toEqual([[false], [true]]);
    expect(villagesIn(dir, write).read(code)).toEqual(some());
  });

  it('what the system says of a file never has its code in it', async () => {
    writeFileSync(join(dir, 'ABCDEFGH.json'), JSON.stringify(some()));
    const villages = villagesIn(dir, write);
    // A folder where there was a file: Node says which one in its message, to read and to write.
    rmSync(join(dir, 'ABCDEFGH.json'));
    mkdirSync(join(dir, 'ABCDEFGH.json', 'x'), { recursive: true });
    expect(villages.read('ABCDEFGH')).toBe('strange');
    villages.write('ABCDEFGH', some(), () => {});
    await villages.settled();
    expect(errors()).toEqual([
      expect.stringContaining('the village AB… cannot be read: EISDIR (read)'),
      expect.stringMatching(/a village was not written: E[A-Z]+ \(rename\)/),
    ]);
    // Nothing is left half written.
    expect(files()).toEqual(['ABCDEFGH.json']);
    expect(JSON.stringify(log)).not.toContain('ABCDEFGH');
  });

  it('a folder where nothing can be written is told of when the server starts', () => {
    writeFileSync(join(dir, 'ABCDEFGH.json'), JSON.stringify(some()));
    // As without permission, which would not stop a test that runs as root.
    mkdirSync(join(dir, 'probe.new'));
    expect(villagesIn(dir, write)).toBe(NO_VILLAGES);
    expect(log).toEqual([{ event: 'warning', message: expect.stringMatching(/VILLAGES_DIR.*E[A-Z]+ \(open\)/) }]);
    rmSync(join(dir, 'probe.new'), { recursive: true });
    log = [];
    expect(villagesIn(dir, write).read('ABCDEFGH')).toEqual(some());
    expect([files(), log]).toEqual([['ABCDEFGH.json'], []]);
  });

  it.each([
    ['cut', '{"v":1,"village":{', /JSON/],
    ['empty', '', /JSON/],
    ['of a later version', JSON.stringify({ ...some(), v: 2 }), /not a village/],
    ['too big', JSON.stringify(some()) + ' '.repeat(20_000), /too big/],
  ])('a file that is %s is not opened nor touched', (_, text, why) => {
    writeFileSync(join(dir, 'ABCDEFGH.json'), text);
    expect(villagesIn(dir, write).read('ABCDEFGH')).toBe('strange');
    expect(readFileSync(join(dir, 'ABCDEFGH.json'), 'utf8')).toBe(text);
    expect(errors()).toEqual([expect.stringMatching(why)]);
    expect(errors()[0]).not.toContain('ABCDEFGH');
  });

  it('forgets those that nobody has opened in a year, and no other file', async () => {
    let now = Date.now();
    const old = (now - FORGOTTEN_AFTER_MS - 1000) / 1000;
    for (const name of ['ABCDEFGH.json', 'BCDEFGHJ.json', 'notes.json']) {
      writeFileSync(join(dir, name), JSON.stringify(some()));
      utimesSync(join(dir, name), old, name === 'BCDEFGHJ.json' ? now / 1000 : old);
    }
    const villages = villagesIn(dir, write, () => now);
    expect(files()).toEqual(['BCDEFGHJ.json', 'notes.json']);
    expect(villages.read('ABCDEFGH')).toBe('missing');
    // Opening it is enough, although nothing changes.
    now += FORGOTTEN_AFTER_MS - 1000;
    expect(villages.read('BCDEFGHJ')).toEqual(some());
    now += FORGOTTEN_AFTER_MS / 2;
    villages.sweep();
    expect(villages.read('BCDEFGHJ')).toEqual(some());
    now += FORGOTTEN_AFTER_MS + 1000;
    villages.sweep();
    expect(villages.read('BCDEFGHJ')).toBe('missing');
    expect(files()).toEqual(['notes.json']);
  });

  it('what waits to be written is not touched by whoever goes on with it', async () => {
    const villages = villagesIn(dir, write);
    villages.write('ABCDEFGH', some(), () => {});
    const read = villages.read('ABCDEFGH');
    expect(read).toEqual(some());
    expect(Object.assign((read as Saved).village, { relics: [] })).not.toEqual(some().village);
    expect(villages.read('ABCDEFGH')).toEqual(some());
    await villages.settled();
  });

  it('keeps no more than so many', async () => {
    const villages = villagesIn(dir, write, Date.now, 2);
    const codes = [villages.found(), villages.found(), villages.found()];
    expect(codes.map((code) => code === null)).toEqual([false, false, true]);
    villages.write(codes[0]!, some(), () => {});
    await villages.settled();
    expect(files()).toEqual([`${codes[0]}.json`]);
  });

  it('the place of one that is not there any more is for another', async () => {
    let now = Date.now();
    const villages = villagesIn(dir, write, () => now, 1);
    // Also that of a code that came from another day.
    villages.write('ABCDEFGH', some(), () => {});
    await villages.settled();
    expect(villages.found()).toBeNull();
    rmSync(join(dir, 'ABCDEFGH.json'));
    expect(villages.read('ABCDEFGH')).toBe('missing');
    const code = villages.found()!;
    villages.write(code, some(), () => {});
    await villages.settled();
    expect(villages.found()).toBeNull();
    now += 2 * FORGOTTEN_AFTER_MS;
    villages.sweep();
    expect(files()).toEqual([]);
    expect(villages.found()).not.toBeNull();
  });

  it('makes the folder if it is not there', async () => {
    const villages = villagesIn(join(dir, 'a', 'b'), write);
    villages.write('ABCDEFGH', some(), () => {});
    await villages.settled();
    expect([readdirSync(join(dir, 'a', 'b')), log]).toEqual([['ABCDEFGH.json'], []]);
  });

  it('without a folder, or with one that cannot be used, the game goes on and keeps nothing', () => {
    expect(villagesIn('', write)).toBe(NO_VILLAGES);
    expect(log).toEqual([]);
    writeFileSync(join(dir, 'file'), '');
    expect(villagesIn(join(dir, 'file'), write)).toBe(NO_VILLAGES);
    expect(log).toMatchObject([{ event: 'warning', message: expect.stringContaining('VILLAGES_DIR') }]);
    expect([NO_VILLAGES.found(), NO_VILLAGES.read('ABCDEFGH')]).toEqual([null, 'away']);
  });

  it('a code can be written in several ways, and only as a code', () => {
    expect(['abcd-efgh', ' ABCD EFGH ', 'ABCDEFGH'].map(villageCode)).toEqual(Array(3).fill('ABCDEFGH'));
    expect(['ABCD', 'ABCDEFG0', '../../etc', 'ABCDEFGHJ', ''].map(villageCode)).toEqual(Array(5).fill(null));
  });
});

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
    // Nobody takes the seat of somebody who is there, not even with their token.
    const other = s.come({ t: 'join', code, seat, token }, '10.0.0.3');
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
