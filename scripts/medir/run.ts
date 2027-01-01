import { setTimeout as sleep } from 'node:timers/promises';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CDPSession, Page } from 'puppeteer-core';
import { build } from 'vite';
import type { BiomeId } from '../../packages/shared/src/index.ts';
import { SCENARIOS, type ScenarioName } from '../../packages/shared/src/scenarios.ts';
import { LINGERS } from '../../packages/client/src/render/behind.ts';
import { SOFTWARE_GPU, isSoftware, openBrowser, type OpenBrowser } from '../ver/browser.ts';
import type { Options } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { judge, type Measures, type Verdict } from './budgets.ts';
import { measureDownload } from './download.ts';
import { fingersOn, type HandsDown } from './fingers.ts';
import { readGarbage, type AllocationNode, type Garbage } from './garbage.ts';
import { grownThrough, keptThrough, readHeap } from './heap.ts';
import { measureCheat, measureDrift, measureNetwork, measureRecovery } from './net.ts';
import { installMeter } from './page.ts';
import type { QueueRule } from './rules.ts';

const ROOT = resolve(import.meta.dirname, '../..');
/** The compiler and the memory reach their usual rhythm before anything is written down. */
export const PLAY_MS = { before: 1500, measured: 6000 };
/** With the fingers, what is theirs and nothing else: the compiler already knows the rest. */
const TOUCH_MS = { before: 500, measured: 3000 };
const LEAK_FRAME_MS = 50;
/** The page keeps the last 24 snapshots, 1.6 s, and what jumps or burns takes less to disappear. */
const CALM_MS = 2000;
/** Nothing happens meanwhile, so it goes by in few frames. */
const CALM_FRAME_MS = 100;
/** For a sound that is cut to die away. */
const HUSH_MS = 150;
/** Pools fill up during the first restarts: only what grows after them is a leak. */
const RESTARTS = { before: 10, measured: 20 };
const NETWORK_SEEDS = 5;
/** What the fixed work of the meter takes on the machine of the project. */
const FIXED_MS = 1.2;

/** What the tests change to see each budget fail. The command line cannot reach it. */
export interface Lab {
  /** Where the beast walks. Without it, where games start. */
  biome?: BiomeId;
  /** Folder for this run. */
  work?: string;
  /** A client with the test access already built, and a browser already open, instead of its own. */
  dist?: string;
  open?: () => Promise<OpenBrowser>;
  /** Changes a build before it is opened. */
  spoil?: (dist: string) => void;
  rule?: QueueRule;
  /** Less, for what breaks its budget from the first frame. */
  play?: typeof PLAY_MS;
  /** Fewer, for a leak that is seen at once. */
  restarts?: typeof RESTARTS;
}

export interface Report {
  renderer: string;
  software: boolean;
  verdicts: Verdict[];
  garbage: Garbage;
}

function percentile(values: readonly number[], q: number): number {
  return values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * q)];
}
const tenths = (n: number): string => n.toFixed(1);

export async function measureFrames(
  page: Page,
  cdp: CDPSession,
  session: Session,
  { url, dist, gpu, play, hands }: { url: string; dist: string; gpu: boolean; play: typeof PLAY_MS; hands?: HandsDown },
) {
  const holds = hands ?? page.mouse;
  await holds.down();
  await session.advance(play.before);
  await cdp.send('HeapProfiler.startSampling', {
    samplingInterval: 16_384,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  });
  await page.evaluate((on) => window.__meter.start(on), gpu);
  await session.advance(play.measured);
  const frames = await page.evaluate(() => window.__meter.stop());
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  await holds.up();

  const garbage = readGarbage(profile.head as AllocationNode, url, dist, play.measured / 1000);
  const cpu = frames.map((f) => f.cpu),
    image = frames.map((f) => f.image),
    fixed = frames.map((f) => f.fixed);
  // On a borrowed machine the clock says more about it than about the game: the same code took from 9 to 20 ms.
  const slowness = gpu ? 1 : percentile(fixed, 0.5) / FIXED_MS;
  const measures: Measures = {
    cpu: {
      value: percentile(cpu, 0.95) / slowness,
      note: `mediana ${tenths(percentile(cpu, 0.5) / slowness)} · p99 ${tenths(percentile(cpu, 0.99) / slowness)}${
        gpu ? '' : ` · de reloj ${tenths(percentile(cpu, 0.95))}, en una máquina ${slowness.toFixed(2)} veces más lenta`
      }`,
    },
    draws: { value: Math.max(...frames.map((f) => f.draws)) },
    garbage: {
      value: garbage.rate,
      note: garbage.shares
        .slice(0, 3)
        .map(({ name, rate }) => `${name} ${Math.round((100 * rate) / garbage.rate)}%`)
        .join(', '),
    },
  };
  if (gpu) measures.image = { value: percentile(image, 0.5), note: `p95 ${tenths(percentile(image, 0.95))}` };
  return { measures, garbage };
}

async function measureLeaks(
  page: Page,
  cdp: CDPSession,
  session: Session,
  server: ScenarioServer,
  restarts: typeof RESTARTS,
): Promise<Measures> {
  await cdp.send('Performance.enable');
  // The drawings that are not needed there are let go some seconds after: in the middle, it would hide any leak.
  server.freeze();
  await session.advance((LINGERS + 1) * 1000, CALM_FRAME_MS);
  server.run(null);
  const count = async () => {
    // Both times with nothing on the field: how many shots and enemies there are depends on the tick, and that alone was
    // up to 17 kB.
    Object.assign(server.world, { enemies: [], projectiles: [], pickups: [] });
    server.freeze();
    await session.advance(CALM_MS, CALM_FRAME_MS);
    await page.evaluate(() => {
      // Sounds follow the real clock, as the music does: all these restarts fit in one of them, and what is still heard
      // is not a leak. Whatever the mixer keeps of one that has ended is.
      const mixer = window.__ce!.sound.player['mixer'];
      for (const id of mixer?.['voices'].keys() ?? []) mixer!.stop(id);
      // An element keeps its last transitions until its style is worked out again: 10 kB, more or less by chance.
      const still = new CSSStyleSheet();
      still.replaceSync('*, *::before, *::after { transition: none !important; animation: none !important }');
      for (const sheets of [[still], []]) {
        document.adoptedStyleSheets = sheets;
        getComputedStyle(document.body).getPropertyValue('opacity');
      }
    });
    await sleep(HUSH_MS);
    // The snapshot collects as well, but once is not enough: 1 kB for each restart was still there.
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const read = (name: string): number => metrics.find((m) => m.name === name)!.value;
    const found = {
      heap: await readHeap(cdp),
      listeners: read('JSEventListeners'),
      nodes: read('Nodes'),
      sprites: await page.evaluate(() => window.__meter.sprites()),
    };
    server.run(null);
    return found;
  };
  const restart = async (): Promise<void> => {
    // The beast starves in one tick, and whoever plays presses the button.
    Object.assign(server.world, { food: 0, beastHp: 0.01 });
    await session.advance(4 * LEAK_FRAME_MS, LEAK_FRAME_MS);
    // The first one skips how the journey ends, if its drawings are there. The next one completes the tree, once it has
    // begun to grow, and the last one starts again.
    const { world } = server;
    for (let presses = 0; presses < 3 && server.world === world; presses++) {
      await session.advance(1100, LEAK_FRAME_MS);
      await page.evaluate(() => document.querySelector<HTMLButtonElement>('dialog[open] #go')!.click());
      await session.advance(4 * LEAK_FRAME_MS, LEAK_FRAME_MS);
    }
    if (server.world === world) throw new Error('la partida no se reinicia');
    SCENARIOS.estres.setUp(server.world);
    await session.advance(6 * LEAK_FRAME_MS, LEAK_FRAME_MS);
  };
  for (let i = 0; i < restarts.before; i++) await restart();
  const before = await count();
  const half = Math.ceil(restarts.measured / 2);
  for (let i = 0; i < half; i++) await restart();
  const middle = await count();
  for (let i = 0; i < half; i++) await restart();
  const after = await count();
  const moments = [before, middle, after];
  const kept = keptThrough(moments.map(({ heap }) => heap));
  return {
    leakedMemory: {
      value: kept.reduce((sum, [, bytes]) => sum + bytes, 0) / 1000 / (2 * half),
      note: `en ${2 * half} reinicios, sobre todo ${kept
        .slice(0, 3)
        .map(([type]) => type)
        .join(', ')}`,
    },
    leakedListeners: { value: grownThrough(moments.map((m) => m.listeners)), note: `hay ${after.listeners}` },
    leakedNodes: { value: grownThrough(moments.map((m) => m.nodes)), note: `hay ${after.nodes}` },
    leakedSprites: { value: after.sprites - before.sprites, note: `hay ${after.sprites}` },
  };
}

export function measureNet(rule: QueueRule | null): Measures {
  const at = (name: Parameters<typeof measureNetwork>[0]) => measureNetwork(name, rule, NETWORK_SEEDS);
  const jitter = at('150 ±30 ms');
  return {
    delay: { value: jitter.delay },
    uneven: { value: Math.max(jitter.uneven, at('80 ±10 ms').uneven) },
    unevenLossy: {
      value: Math.max(
        at('150 ±30 ms, 1% pérdida').uneven,
        at('200 ±60 ms, 2% pérdida').uneven,
        at('80 ms, cortes de 400 ms').uneven,
      ),
    },
    recovery: { value: measureRecovery(rule) },
    drift: { value: measureDrift(rule) },
    cheat: { value: measureCheat(rule) },
  };
}

/** With a scenario, only what depends on what is on the screen. Without it, everything, with the load of `estres`. */
export async function medir(ci: boolean, lab: Lab = {}, only: ScenarioName | null = null): Promise<Report> {
  const work = lab.work ?? join(ROOT, '.verify/medir');
  const production = join(work, 'produccion'),
    bench = join(work, 'cliente');
  // In CI not even the size of the picture matters.
  const options: Options = {
    scenario: only ?? 'estres',
    steps: [],
    net: null,
    browser: 'chrome',
    size: ci ? { width: 640, height: 360 } : { width: 1920, height: 1080 },
    biome: lab.biome,
  };
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const servers: ScenarioServer[] = [];
  let opened: OpenBrowser | undefined;
  try {
    if (!only) {
      await build({
        root: join(ROOT, 'packages/client'),
        logLevel: 'error',
        build: { outDir: production, emptyOutDir: true, reportCompressedSize: false },
      });
      lab.spoil?.(production);
    }
    if (lab.dist) cpSync(lab.dist, bench, { recursive: true });
    // Whoever chooses a scenario wants to know which file to look at.
    else await buildClient(bench, { maps: only !== null });
    lab.spoil?.(bench);
    const serve = async (dist: string): Promise<{ server: ScenarioServer; url: string }> => {
      const server = new ScenarioServer(dist);
      servers.push(server);
      return { server, url: await server.listen() };
    };
    const net = only ? {} : measureNet(lab.rule ?? null);

    const gpu = process.env.CI ? SOFTWARE_GPU : undefined;
    opened = await (lab.open?.() ?? openBrowser(options, join(work, 'perfil'), gpu));
    const { browser, tabs } = opened;
    const { server, url } = await serve(bench);
    const productionUrl = only ? null : (await serve(production)).url;
    const page = await tabs.newPage();
    await page.setViewport({ ...options.size, deviceScaleFactor: 1 });
    const cdp = await page.createCDPSession();
    const session = new Session(browser, page, server, options, work);
    // Nobody looks at this picture. Only without --ci is it measured how long it takes to paint.
    session.paint = ci ? 'none' : 'all';
    // Every 8 real seconds a part of each loop gives way to the next, which does not take the same: on a slow machine
    // that fell in the middle and looked like a leak. What the music takes is measured by `pnpm sonidos medir`.
    session.music = false;
    await page.evaluateOnNewDocument(installMeter);
    await session.open(url, SCENARIOS[options.scenario], ci);
    const where = { url, dist: bench, gpu: !ci };
    const { measures, garbage } = await measureFrames(page, cdp, session, { ...where, play: lab.play ?? PLAY_MS });
    const touched = await measureFrames(page, cdp, session, {
      ...where,
      play: lab.play ?? TOUCH_MS,
      hands: fingersOn(page, session),
    });
    measures.touchCpu = touched.measures.cpu;
    measures.touchGarbage = touched.measures.garbage;
    // Most of the download is waiting to see that nothing else comes, and from here on nothing is timed. In a window of its
    // own: in the same one it would hide this page, which would get no frame until the other ended.
    const [leaks, download] = await Promise.all([
      only ? {} : measureLeaks(page, cdp, session, server, lab.restarts ?? RESTARTS),
      productionUrl === null ? {} : measureDownload(browser, productionUrl, production),
    ]);
    const errors = [...session.consoleErrors, ...server.errors];
    if (errors.length > 0) throw new Error(`el juego falla mientras se mide: ${errors[0]}`);
    return {
      renderer: session.renderer,
      software: isSoftware(session.renderer),
      verdicts: judge({ ...measures, ...leaks, ...download, ...net }, ci),
      garbage,
    };
  } finally {
    await opened?.close().catch(() => {});
    for (const server of servers) server.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}
