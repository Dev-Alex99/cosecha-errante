/* SPIKE. Measures each light mode in a real browser, in real time, with a synthetic stress scene like the audit's.
 * usage: node scripts/luz/medir.ts [--navegador firefox] [--rondas 3] [--seg 8] [--modos hoy,mapa] [--tam 1920x1080,...] [--freno 1,4] */
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Browser, Page } from 'puppeteer-core';
import { openBrowser } from '../ver/browser.ts';
import { readRenderer } from '../ver/page.ts';
import { buildClient } from '../ver/run.ts';
import type { GameHost, Snapshot } from '../../packages/shared/src/index.ts';
import { SCENARIOS, buildWorld } from '../../packages/shared/src/scenarios.ts';

interface Meter {
  on: boolean;
  cpu: number[];
  gap: number[];
  draws: number[];
  gpu: number[];
  timer: boolean;
  renderer: string;
}
/** What the page of the game shows to this script: main.ts puts __ce there, and `probe` puts __m. */
interface Lab {
  __m: Meter;
  __ce?: {
    view: {
      dark: number;
      nights: { dark: number; lights: unknown[] };
      app: { renderer: { gl: WebGL2RenderingContext } };
    };
    game: { frame(dt: number): void; latest: Snapshot | null };
    host: GameHost;
  };
}
type LabWindow = Window & Lab;
/** The part of the timer extension that the types of the browser leave out. */
interface TimerExtension {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

/** The scenario as plain data, because the page cannot import it. */
const fight = ((w) => ({
  clock: w.clock,
  day: w.day,
  stock: w.stock,
  plots: w.plots,
  enemies: w.enemies.map((e) => [e.kind, e.x, e.y]),
  players: [...w.players.values()].map((p) => [p.mover.x, p.mover.y]),
}))(buildWorld(SCENARIOS['pelea-48']));

/** Runs in the page: puts the solo game in the scenario. */
function enterFight(f: typeof fight, frozen: boolean): void {
  const { host } = (window as unknown as Required<Lab>).__ce;
  const { world } = host;
  Object.assign(world, { night: true, clock: f.clock, day: f.day, stock: f.stock, plots: f.plots });
  f.players.forEach(([x, y], id) => {
    if (!world.players.has(id)) world.addPlayer(id);
    Object.assign(world.players.get(id)!.mover, { x, y });
  });
  for (const [kind, x, y] of f.enemies) world.spawnEnemy(kind, x, y);
  if (frozen)
    world.step = () => {
      world.tick++;
    };
}

const ROOT = resolve(import.meta.dirname, '../..');
const { values } = parseArgs({
  options: {
    navegador: { type: 'string', default: 'chrome' },
    rondas: { type: 'string', default: '3' },
    seg: { type: 'string', default: '8' },
    modos: { type: 'string', default: 'hoy,barata,mapa,fina' },
    tam: { type: 'string', default: '1280x720,1920x1080' },
    freno: { type: 'string', default: '1,4' },
    /** The same still frame drawn hundreds of times without waiting for the screen: the honest GPU cost. */
    fijo: { type: 'boolean', default: false },
  },
});
const seconds = Number(values.seg);
const work = join(ROOT, '.verify/medir-luz');
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
await buildClient(join(work, 'dist'));
const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};
// These two headers give the page a clock of 5 µs instead of 100.
const http = createServer((q, r) => {
  const path = join(work, 'dist', new URL(q.url!, 'http://x').pathname.replace(/\/$/, '/index.html'));
  if (!existsSync(path)) return void r.writeHead(404).end();
  r.writeHead(200, {
    'content-type': TYPES[extname(path)] ?? 'application/octet-stream',
    'cross-origin-opener-policy': 'same-origin',
    'cross-origin-embedder-policy': 'require-corp',
  }).end(readFileSync(path));
}).listen(0, '127.0.0.1');
await new Promise((ok) => http.once('listening', ok));
const url = `http://127.0.0.1:${(http.address() as { port: number }).port}/`;

/** Runs in the page before the game: times every frame, counts draw calls and asks the GPU for its time. */
function probe(): void {
  const lab = window as unknown as LabWindow;
  const m: Meter = { on: false, cpu: [], gap: [], draws: [], gpu: [], timer: false, renderer: '' };
  lab.__m = m;
  let draws = 0,
    last = 0;
  const proto = WebGL2RenderingContext.prototype;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const real = Object.getOwnPropertyDescriptor(proto, name)!.value as (...a: number[]) => void;
    Object.defineProperty(proto, name, {
      configurable: true,
      value(this: WebGL2RenderingContext, ...a: number[]) {
        draws++;
        real.apply(this, a);
      },
    });
  }
  let gl: WebGL2RenderingContext | null = null,
    ext: TimerExtension | null = null;
  const queries: WebGLQuery[] = [];
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (run) =>
    raf((now) => {
      if (!gl && lab.__ce) {
        gl = lab.__ce.view.app.renderer.gl;
        ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExtension | null;
        m.timer = ext !== null;
      }
      draws = 0;
      let query: WebGLQuery | null = null;
      if (m.on && gl && ext && queries.length < 8) {
        query = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      }
      const t = performance.now();
      run(now);
      const cost = performance.now() - t;
      if (gl && ext && query) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        queries.push(query);
      }
      if (m.on) {
        m.cpu.push(cost);
        m.draws.push(draws);
        if (last) m.gap.push(now - last);
      }
      last = now;
      while (gl && ext && queries.length > 0 && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
        const done = queries.shift()!;
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT))
          m.gpu.push(Number(gl.getQueryParameter(done, gl.QUERY_RESULT)) / 1e6);
        gl.deleteQuery(done);
      }
    });
}

/** Runs in the page: four players and 48 enemies fight for as long as needed, always in the same amount. */
function stress(): void {
  const { world } = (window as unknown as Required<Lab>).__ce.host;
  let seq = 0;
  setInterval(() => {
    seq++;
    Object.assign(world, { clock: 150, beastHp: 240, food: 60, distance: 0, stock: [60, 40, 30] });
    for (const p of world.players.values()) Object.assign(p, { hp: 100, downed: false });
    world.plots.forEach((p, i) => {
      if (p.stage !== 3 || p.t > 100) world.plots[i] = { stage: 3, crop: i % 3, t: 0 };
    });
    for (let i = 0; world.enemies.length < 48 && i < 48; i++) {
      const a = seq * 1.7 + i * 2.4;
      world.spawnEnemy([0, 1, 0, 2, 3, 0, 1, 4, 2, 5][(seq + i) % 10], Math.cos(a) * 170, Math.sin(a) * 110);
    }
    for (const id of [1, 2, 3]) {
      const a = seq * 0.05 + id * 2;
      world.applyInput(id, {
        seq,
        mx: Math.round(Math.cos(a) * 90),
        my: Math.round(Math.sin(a) * 90),
        ax: Math.round(Math.cos(a * 3) * 200),
        ay: Math.round(Math.sin(a * 3) * 150),
        buttons: 1 | (seq % 40 === id ? 2 : 0),
        crop: id - 1,
      });
    }
  }, 33);
}

/** Runs in the page. Draws one still frame `n` times and waits for the card; returns ms per frame, and ms to ask for it. */
function still(n: number): { total: number; cpu: number } {
  const { view, game } = (window as unknown as Required<Lab>).__ce;
  const { gl } = view.app.renderer;
  const px = new Uint8Array(4);
  const sync = (): void => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let i = 0; i < 60; i++) game.frame(0);
  sync();
  const t = performance.now();
  for (let i = 0; i < n; i++) game.frame(0);
  const cpu = performance.now() - t;
  sync();
  return { total: (performance.now() - t) / n, cpu: cpu / n };
}

/** Runs in the page: proof that the still frame has the whole fight in it. */
function census(): object {
  const { view, game } = (window as unknown as Required<Lab>).__ce;
  const { latest } = game;
  return {
    enemies: latest?.enemies.size,
    players: latest?.players.length,
    night: latest?.night,
    lights: view.nights.lights.length,
  };
}

const pct = (a: number[], p: number): number =>
  a.toSorted((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] ?? NaN;
type Row = { cpu: number[]; gpu: number[]; draws: number[]; gap: number[]; load: string };
const all = new Map<string, Row>();
let renderer = '',
  timer = false;
const modes = values.modos.split(',');
const pause = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
const load = (): string => readFileSync('/proc/loadavg', 'utf8').split(' ')[0];

async function openGame(browser: Browser, mode: string, width: number, height: number): Promise<Page> {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.error('ERROR', mode, String(e)));
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.evaluateOnNewDocument(probe);
  await page.goto(`${url}?luz=${mode}`);
  await page.waitForFunction(() => '__ce' in window);
  await page.click('#solo');
  await page.evaluate(enterFight, fight, values.fijo);
  renderer = String(await page.evaluate(readRenderer));
  return page;
}

for (const tam of values.tam.split(',')) {
  const [width, height] = tam.split('x').map(Number);
  const opened = await openBrowser(
    { browser: values.navegador === 'firefox' ? 'firefox' : 'chrome', size: { width, height } },
    join(work, `perfil-${tam}`),
  );
  const { browser } = opened;
  const fixed = new Map<string, { total: number[]; cpu: number[] }>();
  try {
    for (let round = 0; round < Number(values.rondas); round++)
      for (const freno of values.fijo ? [1] : values.freno.split(',').map(Number))
        for (const mode of round % 2 ? modes.toReversed() : modes) {
          const page = await openGame(browser, mode, width, height);
          if (values.fijo) {
            await pause(4500);
            const row = fixed.get(mode) ?? { total: [], cpu: [] };
            for (let k = 0; k < 4; k++) {
              const r = await page.evaluate(still, 400);
              row.total.push(r.total);
              row.cpu.push(r.cpu);
            }
            fixed.set(mode, row);
            if (round === 0) console.log(tam, mode, JSON.stringify(await page.evaluate(census)));
            await page.close();
            continue;
          }
          await page.evaluate(stress);
          await page.mouse.move(width * 0.7, height * 0.45);
          await page.mouse.down();
          await page.keyboard.down('KeyD');
          if (freno > 1) await page.emulateCPUThrottling(freno);
          await pause(4500);
          await page.evaluate(() => {
            (window as unknown as Lab).__m.on = true;
          });
          await page.keyboard.up('KeyD');
          await page.keyboard.down('KeyA');
          await pause(seconds * 1000);
          const r = await page.evaluate(() => {
            const m = (window as unknown as Lab).__m;
            m.on = false;
            return m;
          });
          if (round === 0 && freno === 1)
            await page.screenshot({ path: join(work, `${mode}-${tam}.png`) as `${string}.png` });
          timer = r.timer;
          const k = `${tam} x${freno} ${mode}`;
          const row = all.get(k) ?? { cpu: [], gpu: [], draws: [], gap: [], load: '' };
          row.cpu.push(...r.cpu);
          row.gpu.push(...r.gpu);
          row.draws.push(...r.draws);
          row.gap.push(...r.gap);
          row.load += ` ${load()}`;
          all.set(k, row);
          await page.close();
        }
  } finally {
    await opened.close();
  }
  for (const [m, r] of fixed)
    console.log(
      `${tam} ${m} | ms por cuadro min ${pct(r.total, 0).toFixed(3)} p50 ${pct(r.total, 0.5).toFixed(3)} | ` +
        `solo pedirlo min ${pct(r.cpu, 0).toFixed(3)} p50 ${pct(r.cpu, 0.5).toFixed(3)}`,
    );
}
http.close();
http.closeAllConnections();
const lines = [`${renderer} · timer GPU ${timer} · carga ${load()}`];
if (all.size > 0)
  lines.push('caso | n | cpu p50 p95 p99 | gpu p10 p50 p95 | draws p50 max | entre cuadros p50 p95 | carga');
for (const [k, r] of all) {
  const f = (a: number[], ...ps: number[]): string => ps.map((p) => pct(a, p).toFixed(2)).join(' ');
  lines.push(
    `${k} | ${r.cpu.length} | ${f(r.cpu, 0.5, 0.95, 0.99)} | ${f(r.gpu, 0.1, 0.5, 0.95)} | ` +
      `${pct(r.draws, 0.5)} ${Math.max(...r.draws)} | ${f(r.gap, 0.5, 0.95)} |${r.load}`,
  );
}
writeFileSync(join(work, 'resultado.txt'), `${lines.join('\n')}\n`);
console.log(lines.join('\n'));
