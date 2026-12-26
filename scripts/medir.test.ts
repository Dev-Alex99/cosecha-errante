import { randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { BUDGETS, judge, type BudgetName } from './medir/budgets.ts';
import { measureCorrection, measureNetwork, measureRecovery } from './medir/net.ts';
import { measureNet, medir } from './medir/run.ts';
import { RULES, type QueueRule } from './medir/rules.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

const WORK = resolve(import.meta.dirname, '../.verify/medir-test');

/** Breaks every budget that depends on the page. It becomes a script of the game, so it cannot use anything from here. */
function misbehave(): void {
  for (const file of ['gordo.js', 'gordo.png', 'gordo.ogg']) void fetch(`/assets/${file}`);
  const kept: unknown[] = [];
  let frame = 0;
  function loop(): void {
    requestAnimationFrame(loop);
    if (!window.__ce?.game) return;
    kept[0] = Array.from({ length: 30_000 }, (_, i) => i + 0.5);
    const { gl } = window.__ce.view.app.renderer;
    for (let i = 0; i < 20; i++) gl!.drawArrays(gl!.TRIANGLES, 0, 0);
    // The bench stops performance.now and Date.now, but not this clock. One frame in 15 is enough for the p95.
    const start = new Date().getTime();
    if (frame++ < 500 && frame % 15 === 0) while (new Date().getTime() - start < 25);
  }
  requestAnimationFrame(loop);
  addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id !== 'go' || !window.__ce) return;
    kept.push(Array.from({ length: 10_000 }, (_, i) => i + 0.5));
    addEventListener('resize', () => kept.length);
    document.body.append(document.createElement('i'));
    const { stage } = window.__ce.view.app as unknown as { stage: { children: object[]; addChild(c: object): void } };
    const Container = stage.children[0].constructor as new () => object;
    stage.addChild(new Container());
  });
}

function spoil(dist: string): void {
  for (const [file, bytes] of [
    ['gordo.js', 300_000],
    ['gordo.png', 300_000],
    ['gordo.ogg', 900_000],
  ] as const)
    writeFileSync(join(dist, 'assets', file), randomBytes(bytes));
  const index = join(dist, 'index.html');
  const script = `<script>(${misbehave.toString()})()</script></head>`;
  writeFileSync(index, readFileSync(index, 'utf8').replace('</head>', script));
  // Or the server would go on giving the page as it was.
  for (const extension of ['.br', '.gz']) rmSync(index + extension, { force: true });
}

/** Waits when it should not, gives in to whoever sends too much and never makes up for a cut. */
const WORST: QueueRule = {
  bank: 12,
  earn: 3,
  create: () => (seat, tick) => (seat.queued >= 12 ? 3 : tick % 4 < 2 ? 0 : 2),
};

describe('pnpm medir', { timeout: 60_000 }, () => {
  afterAll(() => rmSync(WORK, { recursive: true, force: true }));

  it('sees every budget broken', async () => {
    const { verdicts } = await medir(true, {
      work: WORK,
      dist: await sharedClient(),
      open: sharedBrowser,
      spoil,
      rule: WORST,
    });
    const broken = verdicts.filter((v) => !v.ok).map((v) => v.name);
    // With --ci the time of the image is not even measured.
    const all = (Object.keys(BUDGETS) as BudgetName[]).filter((name) => name !== 'image');
    expect(broken.toSorted()).toEqual(all.toSorted());
  });

  it('judges the time of the image only with a graphics card', () => {
    const slow = { image: { value: 30 }, cpu: { value: 10 } };
    expect(judge(slow, false).map((v) => [v.name, v.ok])).toEqual([
      ['cpu', false],
      ['image', false],
    ]);
    expect(judge(slow, true).map((v) => [v.name, v.ok])).toEqual([
      ['cpu', true],
      ['image', true],
    ]);
    expect(judge({ cpu: { value: NaN } }, false)[0].ok).toBe(false);
  });
});

it('at 150 ms, an upgrade the client knows about is predicted as well as none', () => {
  // The snapshot rounds each position to 1/16 of a pixel.
  const ROUNDING = 1 / 16;
  for (let seed = 1; seed <= 3; seed++) {
    const [none, both] = [measureCorrection('nobody', seed), measureCorrection('both', seed)];
    expect(both.p95).toBeLessThan(none.p95 + ROUNDING / 2);
    expect(both.max).toBeLessThan(none.max + ROUNDING);
    expect([none.shots, both.shots]).toEqual([0, 0]);
  }
  // What it was before: this measure notices it.
  const alone = measureCorrection('server', 1);
  expect(alone.p95).toBeGreaterThan(0.5);
  expect(alone.shots).toBeGreaterThan(10);
});

describe('the network comparison', () => {
  it('finds the faults of each rule that was discarded', () => {
    expect(measureRecovery(RULES['antes de #12'])).toBe(Infinity);
    expect(measureNetwork('150 ±30 ms', RULES['vaciar siempre'], 2).uneven).toBeGreaterThan(20);
    expect(judge(measureNet(null), false).filter((v) => !v.ok)).toEqual([]);
  });

  it('measures the same whether a rule is in GameHost or in the list', () => {
    const copy: QueueRule = {
      bank: 12,
      earn: 1.005,
      create: () => {
        let low = 12,
          slack = 0;
        return ({ queued, budget }, tick) => {
          low = Math.min(low, queued);
          if (tick % 30 === 0) {
            slack = Math.max(0, low - 1);
            low = 12;
          }
          if (queued <= 5 && slack === 0) return 1;
          if (queued >= 2 && budget >= 2) slack = Math.max(0, slack - 1);
          return 2;
        };
      },
    };
    for (const network of ['200 ±60 ms, 2% pérdida', '80 ms, cortes de 400 ms'] as const)
      expect(measureNetwork(network, copy, 2)).toEqual(measureNetwork(network, null, 2));
  });
});
