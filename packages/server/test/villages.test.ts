import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Biome, RUINS, type Saved } from '@ce/shared';
import type { LogEvent } from '../src/log.ts';
import { FORGOTTEN_AFTER_MS, NO_VILLAGES, villageCode, villagesIn } from '../src/villages.ts';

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
