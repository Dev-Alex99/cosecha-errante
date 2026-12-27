import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CDPSession, Page } from 'puppeteer-core';
import { build } from 'vite';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';
import { SOFTWARE_GPU, isSoftware, openBrowser, type OpenBrowser } from '../ver/browser.ts';
import type { Options } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { judge, type Measures, type Verdict } from './budgets.ts';
import { measureDownload } from './download.ts';
import { measureCheat, measureDrift, measureNetwork, measureRecovery } from './net.ts';
import { installMeter } from './page.ts';
import type { QueueRule } from './rules.ts';

const ROOT = resolve(import.meta.dirname, '../..');
/** The compiler and the memory reach their usual rhythm before anything is written down. */
const WARM_UP_MS = 1500;
const MEASURE_MS = 6000;
const LEAK_FRAME_MS = 50;
/** Pools fill up during the first restarts: only what grows after them is a leak. */
const RESTARTS = { before: 10, measured: 20 };
const NETWORK_SEEDS = 5;

/** What the tests change to see each budget fail. The command line cannot reach it. */
export interface Lab {
  /** Folder for this run. */
  work?: string;
  /** A client with the test access already built, and a browser already open, instead of its own. */
  dist?: string;
  open?: () => Promise<OpenBrowser>;
  /** Changes a build before it is opened. */
  spoil?: (dist: string) => void;
  rule?: QueueRule;
}

export interface Report {
  renderer: string;
  software: boolean;
  verdicts: Verdict[];
}

function percentile(values: readonly number[], q: number): number {
  return values.toSorted((a, b) => a - b)[Math.floor((values.length - 1) * q)];
}
const tenths = (n: number): string => n.toFixed(1);

interface AllocationNode {
  callFrame: { functionName: string; url: string };
  selfSize: number;
  children: AllocationNode[];
}

/** Bytes asked for by the game, whether or not they were already collected, and by which functions. */
function addUp(root: AllocationNode, origin: string): { total: number; top: string[] } {
  const byFunction = new Map<string, number>();
  let total = 0;
  const visit = (node: AllocationNode, owner: string | null): void => {
    // What the engine or the browser allocates belongs to the function of the game that called them.
    const own = node.callFrame.url.startsWith(origin) ? node.callFrame.functionName || '(anónima)' : owner;
    if (own !== null) {
      total += node.selfSize;
      byFunction.set(own, (byFunction.get(own) ?? 0) + node.selfSize);
    }
    for (const child of node.children) visit(child, own);
  };
  visit(root, null);
  const top = [...byFunction].toSorted(([, a], [, b]) => b - a).slice(0, 3);
  return { total, top: top.map(([name, bytes]) => `${name} ${Math.round((100 * bytes) / total)}%`) };
}

async function measureFrames(page: Page, cdp: CDPSession, session: Session, url: string, gpu: boolean) {
  await page.mouse.down();
  await session.advance(WARM_UP_MS);
  await cdp.send('HeapProfiler.startSampling', {
    samplingInterval: 16_384,
    includeObjectsCollectedByMajorGC: true,
    includeObjectsCollectedByMinorGC: true,
  });
  await page.evaluate((on) => window.__meter.start(on), gpu);
  await session.advance(MEASURE_MS);
  const frames = await page.evaluate(() => window.__meter.stop());
  const { profile } = await cdp.send('HeapProfiler.stopSampling');
  await page.mouse.up();

  const garbage = addUp(profile.head, url);
  const cpu = frames.map((f) => f.cpu),
    image = frames.map((f) => f.image);
  const measures: Measures = {
    cpu: {
      value: percentile(cpu, 0.95),
      note: `mediana ${tenths(percentile(cpu, 0.5))} · p99 ${tenths(percentile(cpu, 0.99))}`,
    },
    draws: { value: Math.max(...frames.map((f) => f.draws)) },
    garbage: { value: garbage.total / 1e6 / (MEASURE_MS / 1000), note: garbage.top.join(', ') },
  };
  if (gpu) measures.image = { value: percentile(image, 0.5), note: `p95 ${tenths(percentile(image, 0.95))}` };
  return measures;
}

async function measureLeaks(page: Page, cdp: CDPSession, session: Session, server: ScenarioServer): Promise<Measures> {
  await cdp.send('Performance.enable');
  const count = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { metrics } = await cdp.send('Performance.getMetrics');
    const read = (name: string): number => metrics.find((m) => m.name === name)!.value;
    return {
      heap: read('JSHeapUsedSize'),
      listeners: read('JSEventListeners'),
      nodes: read('Nodes'),
      sprites: await page.evaluate(() => window.__meter.sprites()),
    };
  };
  const restart = async (): Promise<void> => {
    // The beast starves in one tick, and whoever plays presses the button.
    Object.assign(server.world, { food: 0, beastHp: 0.01 });
    await session.advance(4 * LEAK_FRAME_MS, LEAK_FRAME_MS);
    await page.evaluate(() => document.querySelector<HTMLButtonElement>('dialog[open] #go')!.click());
    const { world } = server;
    await session.advance(4 * LEAK_FRAME_MS, LEAK_FRAME_MS);
    if (server.world === world) throw new Error('la partida no se reinicia');
    SCENARIOS.estres.setUp(server.world);
    await session.advance(6 * LEAK_FRAME_MS, LEAK_FRAME_MS);
  };
  for (let i = 0; i < RESTARTS.before; i++) await restart();
  const before = await count();
  for (let i = 0; i < RESTARTS.measured; i++) await restart();
  const after = await count();
  return {
    leakedMemory: {
      value: Math.max(0, (after.heap - before.heap) / 1000 / RESTARTS.measured),
      note: `${tenths(before.heap / 1e6)} a ${tenths(after.heap / 1e6)} MB en ${RESTARTS.measured} reinicios`,
    },
    leakedListeners: { value: after.listeners - before.listeners, note: `hay ${after.listeners}` },
    leakedNodes: { value: after.nodes - before.nodes, note: `hay ${after.nodes}` },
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

export async function medir(ci: boolean, lab: Lab = {}): Promise<Report> {
  const work = lab.work ?? join(ROOT, '.verify/medir');
  const production = join(work, 'produccion'),
    bench = join(work, 'cliente');
  // In CI not even the size of the picture matters.
  const options: Options = {
    scenario: 'estres',
    steps: [],
    net: null,
    browser: 'chrome',
    size: ci ? { width: 640, height: 360 } : { width: 1920, height: 1080 },
  };
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  const servers: ScenarioServer[] = [];
  let opened: OpenBrowser | undefined;
  try {
    await build({
      root: join(ROOT, 'packages/client'),
      logLevel: 'error',
      build: { outDir: production, emptyOutDir: true, reportCompressedSize: false },
    });
    if (lab.dist) cpSync(lab.dist, bench, { recursive: true });
    else await buildClient(bench);
    lab.spoil?.(production);
    lab.spoil?.(bench);
    const serve = async (dist: string): Promise<{ server: ScenarioServer; url: string }> => {
      const server = new ScenarioServer(dist);
      servers.push(server);
      return { server, url: await server.listen() };
    };
    const net = measureNet(lab.rule ?? null);

    const gpu = process.env.CI ? SOFTWARE_GPU : undefined;
    opened = await (lab.open?.() ?? openBrowser(options, join(work, 'perfil'), gpu));
    const { browser, tabs } = opened;
    const { url: productionUrl } = await serve(production);
    const { server, url } = await serve(bench);
    const page = await tabs.newPage();
    await page.setViewport({ ...options.size, deviceScaleFactor: 1 });
    const cdp = await page.createCDPSession();
    const session = new Session(browser, page, server, options, work);
    // Nobody looks at this picture. Only without --ci is it measured how long it takes to paint.
    session.paint = ci ? 'none' : 'all';
    await page.evaluateOnNewDocument(installMeter);
    // Most of the download is waiting to see that nothing else comes. Nothing is timed until both have ended.
    const [download] = await Promise.all([
      measureDownload(tabs, productionUrl),
      session.open(url, SCENARIOS.estres, ci),
    ]);
    const frames = await measureFrames(page, cdp, session, url, !ci);
    const leaks = await measureLeaks(page, cdp, session, server);
    const errors = [...session.consoleErrors, ...server.errors];
    if (errors.length > 0) throw new Error(`el juego falla mientras se mide: ${errors[0]}`);
    return {
      renderer: session.renderer,
      software: isSoftware(session.renderer),
      verdicts: judge({ ...frames, ...leaks, ...download, ...net }, ci),
    };
  } finally {
    await opened?.close().catch(() => {});
    for (const server of servers) server.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}
