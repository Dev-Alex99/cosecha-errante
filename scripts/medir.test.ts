import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CDPSession } from 'puppeteer-core';
import { BUDGETS, PART_NAMES, judge, type BudgetName } from './medir/budgets.ts';
import { readGarbage, type AllocationNode } from './medir/garbage.ts';
import { grownThrough, keptThrough, readHeap } from './medir/heap.ts';
import { measureCorrection, measureNetwork, measureRecovery } from './medir/net.ts';
import { installMeter } from './medir/page.ts';
import { measureNet, medir } from './medir/run.ts';
import { RULES, type QueueRule } from './medir/rules.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

const WORK = resolve(import.meta.dirname, '../.verify/medir-test');

/** Breaks every budget that depends on the page. It becomes a script of the game, so it cannot use anything from here. */
function misbehave(parts: string[]): void {
  for (const file of [
    ...parts,
    'gordo.js',
    'gordo.png',
    'day-gordo.webp',
    'entrance-gordo.webp',
    'start-gordo.webm',
    'gordo.webm',
  ])
    void fetch(`/assets/${file}`);
  const kept: unknown[] = [];
  let frame = 0;
  function loop(): void {
    requestAnimationFrame(loop);
    if (!window.__ce?.game) return;
    kept[0] = Array.from({ length: 30_000 }, (_, i) => i + 0.5);
    const { gl } = window.__ce.view.app.renderer;
    for (let i = 0; i < 20; i++) gl!.drawArrays(gl!.TRIANGLES, 0, 0);
    // The bench stops performance.now and Date.now, but not this clock. One frame in 10 is enough for the p95, and
    // so much because on a slow machine it counts as less.
    const start = new Date().getTime();
    if (frame++ < 400 && frame % 10 === 0) while (new Date().getTime() - start < 60);
  }
  requestAnimationFrame(loop);
  addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id !== 'go' || !window.__ce) return;
    // With what follows, some 2 kB.
    kept.push(Array.from({ length: 200 }, (_, i) => i + 0.5));
    addEventListener('resize', () => kept.length);
    document.body.append(document.createElement('i'));
    const { stage } = window.__ce.view.app as unknown as { stage: { children: object[]; addChild(c: object): void } };
    const Container = stage.children[0].constructor as new () => object;
    stage.addChild(new Container());
  });
}

/** One more file of each part of the code. */
const FAT = PART_NAMES.map((name) => `${name.slice('part:'.length)}-gordo.js`);
function spoil(dist: string): void {
  for (const [file, bytes] of [
    ['gordo.js', 300_000],
    ['gordo.png', 300_000],
    ['day-gordo.webp', 300_000],
    ['entrance-gordo.webp', 300_000],
    // It counts as part of the file that the first night waits for.
    ['start-gordo.webm', 900_000],
    ['gordo.webm', 1000],
    ...FAT.map((file) => [file, 30_000] as const),
  ] as const)
    writeFileSync(join(dist, 'assets', file), randomBytes(bytes));
  const index = join(dist, 'index.html');
  const script = `<script>(${misbehave.toString()})(${JSON.stringify(FAT)})</script></head>`;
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
  // On a machine just started, the first Chrome alone took from 1 to 10 s, and up to 40 beside another process.
  beforeAll(async () => {
    await sharedClient();
    await (await sharedBrowser()).close();
  }, 60_000);
  afterAll(() => rmSync(WORK, { recursive: true, force: true }));

  it('sees every budget broken', async () => {
    const { verdicts } = await medir(true, {
      work: WORK,
      dist: await sharedClient(),
      open: sharedBrowser,
      spoil,
      rule: WORST,
      play: { before: 500, measured: 1500 },
      // More than the sprites that may stay, with one for each.
      restarts: { before: 1, measured: 6 },
    });
    const broken = verdicts.filter((v) => !v.ok).map((v) => v.name);
    // With --ci the time of the image is not even measured, and nobody goes to another biome.
    const all = (Object.keys(BUDGETS) as BudgetName[]).filter(
      (name) => !['image', 'crossing', 'arrival', 'approach', 'kept'].includes(name),
    );
    expect(broken.toSorted()).toEqual(all.toSorted());
  });

  it('judges the time of the image only with a graphics card', () => {
    const slow = { image: { value: 30 }, cpu: { value: 10 } };
    expect(judge(slow, false).map((v) => [v.name, v.ok])).toEqual([
      ['cpu', false],
      ['image', false],
    ]);
    expect(judge(slow, true).map((v) => [v.name, v.ok])).toEqual([
      ['cpu', false],
      ['image', true],
    ]);
    expect(judge({ cpu: { value: NaN } }, false)[0].ok).toBe(false);
  });
});

it('sees how long the page has been busy, without what a frame takes', async () => {
  const opened = await sharedBrowser();
  try {
    const page = await opened.tabs.newPage();
    await page.evaluate(installMeter);
    const [busy, frame] = await page.evaluate(async () => {
      const wait = (ms: number): void => {
        for (const until = performance.now() + ms; performance.now() < until;);
      };
      const later = (run: () => void): Promise<void> =>
        new Promise((resolve) => {
          setTimeout(() => {
            run();
            resolve();
          }, 20);
        });
      Object.assign(window, { __ce: { view: { app: { renderer: {} } } }, __ver: { draws: 0 } });
      const { __meter: meter } = window;
      meter.start(false);
      meter.watch();
      await later(() => wait(60));
      await later(() => {});
      const first = meter.blocked();
      meter.watch();
      await later(() => {
        wait(200);
        window.__ver.drawn(200);
      });
      await later(() => {});
      return [first, meter.blocked()];
    });
    expect(busy).toBeGreaterThanOrEqual(60);
    expect(frame).toBeLessThan(150);
  } finally {
    await opened.close();
  }
});

it('says which function leaves the garbage, and in which file it is written', () => {
  const URL = 'http://localhost:1';
  const dist = join(WORK, 'mapas');
  mkdirSync(join(dist, 'assets'), { recursive: true });
  // Its second line comes from the first one of lights.ts, and the third, from a dependency.
  const sources = [
    '../../../../packages/client/src/render/lights.ts',
    '../../../../node_modules/.pnpm/pixi.js@8/node_modules/pixi.js/lib/Batcher.mjs',
  ];
  writeFileSync(
    join(dist, 'assets/index.js.map'),
    JSON.stringify({ version: 3, sources, names: [], mappings: ';AAAA;ACAA' }),
  );
  const node = (name: string, script: string, line: number, mb: number, children: AllocationNode[] = []) => ({
    callFrame: { functionName: name, url: script && `${URL}${script}`, lineNumber: line, columnNumber: 0 },
    selfSize: mb * 1e6,
    children,
  });
  const push = node('push', '', 0, 2);
  const root = node('(root)', '', 0, 50, [
    node('add', '/assets/index.js', 1, 1, [push, node('break', '/assets/index.js', 2, 4)]),
    node('add', '/assets/other.js', 1, 1),
  ]);
  const { rate, shares } = readGarbage(root, URL, dist, 2);
  // What the browser does by itself is not of the game; what a function of the game asks it to do, is.
  expect(rate).toBe(4);
  expect(shares).toEqual([
    { name: 'break', file: 'pixi.js/lib/Batcher.mjs', rate: 2 },
    { name: 'add', file: 'client/src/render/lights.ts', rate: 1.5 },
    { name: 'add', file: '/assets/other.js', rate: 0.5 },
  ]);
});

/** What Chrome would answer, in two pieces, if this was all there is in the memory: type, name and bytes. */
function memoryWith(...things: [type: string, name: string, bytes: number][]): CDPSession {
  const types = [...new Set(things.map(([type]) => type))],
    strings = things.map(([, name]) => name);
  const text = JSON.stringify({
    snapshot: { meta: { node_fields: ['type', 'name', 'self_size'], node_types: [types, 'string', 'number'] } },
    nodes: things.flatMap(([type, , bytes], i) => [types.indexOf(type), i, bytes]),
    strings,
  });
  let hear: (event: { chunk: string }) => void = () => {};
  return {
    on: (_: string, listener: typeof hear) => (hear = listener),
    off: () => {},
    send: async () => [text.slice(0, 40), text.slice(40)].forEach((chunk) => hear({ chunk })),
  } as unknown as CDPSession;
}

describe('the memory that stays', () => {
  it('is read by type, and what is of the browser, by name as well', async () => {
    const heap = await readHeap(
      memoryWith(
        ['object', 'Sprite', 100],
        ['object', 'Array', 20],
        ['native', 'Text', 30],
        ['native', 'Animation', 7],
      ),
    );
    expect(heap).toEqual({ object: 120, 'native Text': 30, 'native Animation': 7 });
  });

  it('leaves out what the engine and the browser keep for themselves', async () => {
    const table = 'blink::HeapHashTableBacking<blink::HashTable<cppgc::internal::BasicMember<blink::Animation>>>';
    const heap = await readHeap(
      memoryWith(
        ['code', 'step', 7000],
        ['native', 'system / WeakArrayList', 900],
        ['native', table, 16_000],
        ['native', 'blink::HeapVectorBacking<cppgc::internal::BasicMember<blink::Animation>>', 8000],
        ['native', 'LayoutShift', 152],
        ['native', 'LayoutShiftAttribution', 40],
        ['native', 'DOMRectReadOnly', 56],
        // The tables of the game do count, and so does what is in those of the browser.
        ['array', '', 4000],
        ['native', 'Animation', 500],
        ['native', 'system / JSArrayBufferData', 2000],
      ),
    );
    expect(heap).toEqual({ array: 4000, 'native Animation': 500, 'native system / JSArrayBufferData': 2000 });
  });

  it('is what grows, whatever the browser lets go of meanwhile', () => {
    const before = { array: 500, 'native Text': 40_000, 'native Font': 80 };
    expect(keptThrough([before, { array: 500, 'native Text': 10_000 }])).toEqual([]);
    const after = { array: 580, 'native Text': 10_000, 'native Animation': 300 };
    expect(keptThrough([before, after])).toEqual([
      ['native Animation', 300],
      ['array', 80],
    ]);
  });

  it('of what is counted one by one is what grows, though the page lets go of others meanwhile', () => {
    expect(grownThrough([157, 160, 163])).toBe(6);
    expect(grownThrough([157, 160, 144])).toBe(3);
    expect(grownThrough([157, 138, 141])).toBe(3);
    expect(grownThrough([157, 157, 157])).toBe(0);
    expect(grownThrough([157, 157, 138])).toBe(0);
  });

  it('is what goes on growing: what is made once and kept is not a leak, whenever it is made', () => {
    const [before, middle, after] = [
      { object: 100, string: 50 },
      { object: 140, string: 50, 'native Animation': 1900 },
      { object: 200, string: 950, 'native Animation': 1900 },
    ];
    expect(keptThrough([before, middle, after])).toEqual([['object', 80]]);
  });
});

it('at 150 ms, the upgrades the client knows about are predicted as well as none', () => {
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
