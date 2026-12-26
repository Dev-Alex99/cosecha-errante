import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { RunResult } from '../packages/shared/test/bot.ts';
import { BANDS, type Bands } from './equilibrio/bands.ts';
import { estimate, hashAll, judge, playAll } from './equilibrio/run.ts';

const ROOT = resolve(import.meta.dirname, '..');
const command = (...args: string[]) =>
  spawnSync(process.execPath, [join(ROOT, 'scripts/equilibrio.ts'), ...args], { encoding: 'utf8' });

describe('the balance report', () => {
  let idle: RunResult[][] = [];
  beforeAll(async () => {
    idle = await playAll({ games: 5, workers: 1, act: false });
  });

  it('fails when nobody plays: the beast falls and the bands say so', () => {
    const failed = judge(idle, BANDS).filter((r) => !r.ok);
    for (const players of [1, 2, 3, 4])
      expect(failed.filter((r) => r.players === players).map((r) => r.metric)).toEqual(
        expect.arrayContaining(['victorias', 'segundos', 'vidaBestia', 'bajas']),
      );
  });

  it('judges every metric by its band, on both sides, and only those with a band', () => {
    const game: RunResult = {
      won: true,
      seconds: 50,
      day: 1,
      beastHp: 50,
      kills: 50,
      awakened: 50,
      downs: 50,
      maxBytes: 0,
      hash: '',
    };
    const results = Array.from({ length: 4 }, () => Array.from({ length: 50 }, () => game));
    const verdict = (band: readonly [number, number]) => {
      const bands: Bands = [
        { segundos: band, vidaBestia: band, bajas: band, despertadas: band, caidas: band },
        { victorias: [0, 80] },
        {},
        {},
      ];
      return judge(results, bands)
        .filter((r) => !r.ok)
        .map((r) => `${r.players} ${r.metric}`);
    };
    const others = ['1 segundos', '1 vidaBestia', '1 bajas', '1 despertadas', '1 caidas'];
    expect(verdict([40, 60])).toEqual(['2 victorias']);
    expect(verdict([51, 60])).toEqual([...others, '2 victorias']);
    expect(verdict([40, 49])).toEqual([...others, '2 victorias']);
  });

  it('gives chance its margin: few games prove little, many prove more', () => {
    const wins = (n: number) =>
      estimate(
        Array.from({ length: n }, () => 100),
        true,
      );
    expect(wins(10).low).toBeLessThan(75);
    expect(wins(100).low).toBeGreaterThan(95);
    const noisy = (n: number) =>
      estimate(
        Array.from({ length: n }, (_, i) => (i % 2) * 100),
        false,
      );
    expect(noisy(10).high - noisy(10).low).toBeGreaterThan(3 * (noisy(200).high - noisy(200).low));
  });

  it('plays the same games whatever the number of workers', async () => {
    const again = await playAll({ games: 5, workers: 3, act: false });
    expect(again).toEqual(idle);
    expect(hashAll(again)).toBe(hashAll(idle));
  });
});

describe('the command', () => {
  it('ends with 1 when the hash is another one, and names both', () => {
    const { status, stdout } = command('--partidas', '5', '--hash', '0123456789ab');
    expect(status).toBe(1);
    expect(stdout).toMatch(/FALLO el hash era 0123456789ab y ahora es [0-9a-f]{12}/);
  });

  it.each([
    [['--partidas', '2'], 'usa un entero de 5 a 2000'],
    [['--procesos', '14'], 'usa un entero de 1 a 3'],
    [['--hash', 'x'], 'no es un hash'],
  ])('rejects %j', (args, message) => {
    const { status, stderr } = command(...args);
    expect(status).toBe(1);
    expect(stderr).toContain(message);
  });
});
