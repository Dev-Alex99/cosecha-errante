import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Browser, KeyInput, Page } from 'puppeteer-core';
import { build } from 'vite';
import { CROPS, ENEMIES, PLOTS, Phase, Stage } from '../../packages/shared/src/index.ts';
import { SCENARIOS, type Scenario } from '../../packages/shared/src/scenarios.ts';
import { isSoftware, openBrowser, type OpenBrowser } from './browser.ts';
import type { Direction, Focus, Options, Step } from './options.ts';
import { installBench, joinPictures, readRenderer, type Reply, type Subject } from './page.ts';
import { ScenarioServer } from './server.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const FRAME_MS = 1000 / 60;
/** Lets the camera and the darkness of the night reach their place before the first step. */
const SETTLE_MS = 4000;
/** A key pressed and released between two ticks would not exist for the game. */
const TAP_MS = 50;
/** What an action gets before the next step, if that step does not pass time by itself. */
const ACTION_MS = 250;
/** Around the subject of a burst, at full resolution: scaled down, the sprites could not be judged. */
const CROP = { width: 320, height: 240 };
const SHEET_WIDTH = 1300;

const PHASES = new Map<number, string>([
  [Phase.Lobby, 'sala'],
  [Phase.Playing, 'jugando'],
  [Phase.Won, 'victoria'],
  [Phase.Lost, 'derrota'],
]);
const STAGES = new Map<number, string>([
  [Stage.Empty, 'vacía'],
  [Stage.Dry, 'seca'],
  [Stage.Growing, 'creciendo'],
  [Stage.Ripe, 'madura'],
  [Stage.Restless, 'inquieta'],
]);

/** What the tests change to see the tool fail. The command line cannot reach it. */
export interface Lab {
  out?: string;
  dist?: string;
  scenario?: Scenario;
  gpu?: string[];
  acceptSoftware?: boolean;
}

export interface Report {
  ok: boolean;
  text: string;
  dir: string;
}

/** Builds the client with the test access. It takes under a second, so the pictures always show the current code. */
export async function buildClient(outDir: string): Promise<void> {
  await build({
    root: join(ROOT, 'packages/client'),
    mode: 'ver',
    logLevel: 'error',
    build: { outDir, emptyOutDir: true, minify: false, reportCompressedSize: false },
  });
}

class Session {
  readonly console: string[] = [];
  readonly consoleErrors: string[] = [];
  readonly pictures: { archivo: string; ms: number; fotogramas?: number }[] = [];
  readonly sounds: { ms: number; sonido: string }[] = [];
  renderer = '';
  /** Game time since the first step. */
  time = 0;
  private last: Reply = { sent: 0, tick: -1, phase: -1, sounds: [] };
  private walking: Direction | null = null;
  private acted = false;
  private readonly releases: { at: number; keys: KeyInput[] }[] = [];
  private readonly page: Page;
  private readonly browser: Browser;
  private readonly server: ScenarioServer;
  private readonly options: Options;
  private readonly dir: string;

  constructor(browser: Browser, page: Page, server: ScenarioServer, options: Options, dir: string) {
    this.browser = browser;
    this.page = page;
    this.server = server;
    this.options = options;
    this.dir = dir;
    page.on('console', (m) => this.note(m.type(), m.text()));
    page.on('pageerror', (e) => this.note('error', e instanceof Error ? (e.stack ?? e.message) : String(e)));
    page.on('requestfailed', (r) => this.note('error', `${r.url()}: ${r.failure()?.errorText ?? 'falló'}`));
  }

  private note(type: string, text: string): void {
    this.console.push(`${Math.round(this.time)} ms ${type}: ${text}`);
    if (type === 'error') this.consoleErrors.push(text);
  }

  async open(url: string, scenario: Scenario, acceptSoftware: boolean): Promise<void> {
    const { page, server } = this;
    await page.evaluateOnNewDocument(installBench);
    await page.goto(url);
    // main.ts ends either with the test access or with the notice.
    await this.until(
      () => !!window.__ce || document.querySelector('#unsupported:not([hidden])') !== null,
      'el juego no termina de cargar',
    );
    const renderer = await page.evaluate(readRenderer);
    if (renderer === null) {
      const notice = await page.$eval('#unsupported', (e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim());
      throw new Error(`no hay WebGL. El juego avisa: «${notice}»`);
    }
    this.renderer = renderer;
    if (isSoftware(renderer) && !acceptSoftware)
      throw new Error(`el navegador dibuja por software (${renderer}): las capturas y tiempos no valdrían`);

    await page.click('#create');
    await this.until(() => !!window.__ce?.game, 'el servidor no deja entrar en la sala');
    server.enter(scenario);
    await page.evaluate(() => window.__ver.reseed());
    await this.advance(200);
    if (this.last.phase === Phase.Lobby) {
      await page.click('#go');
      await this.advance(200);
      if (server.world.phase !== Phase.Playing) throw new Error('la partida no empieza al pulsar el botón de la sala');
    }
    await this.advance(SETTLE_MS, 100);
    server.run(this.options.net);
    this.time = 0;
    this.sounds.length = 0;
  }

  /** Puppeteer's own wait uses the timers of the page in Firefox, and those only move with `frame`. */
  private async until(ready: () => boolean, failure: string): Promise<void> {
    const limit = performance.now() + 15_000;
    while (!(await this.page.evaluate(ready))) {
      if (performance.now() > limit) throw new Error(failure);
      await sleep(10);
    }
  }

  /** Server, network and page move together: nobody runs ahead, whatever each one takes. */
  async advance(ms: number, frame = FRAME_MS): Promise<void> {
    const frames = Math.ceil(ms / frame - 1e-6);
    for (let i = 0; i < frames; i++) {
      const dt = ms / frames;
      this.time += dt;
      this.server.advance(dt);
      this.last = await this.page.evaluate((d, n) => window.__ver.frame(d, n), dt, this.server.delivered);
      for (const sonido of this.last.sounds) this.sounds.push({ ms: Math.round(this.time), sonido });
      await this.server.receive(this.last.sent);
      while (this.releases.length > 0 && this.releases[0].at <= this.time)
        for (const key of this.releases.shift()!.keys) await this.page.keyboard.up(key);
    }
    this.acted = false;
  }

  private async tap(press: () => Promise<void>): Promise<void> {
    await press();
    this.acted = true;
  }

  private async walk(to: Direction | null): Promise<void> {
    const { keyboard } = this.page;
    for (const key of keysOf(this.walking)) await keyboard.up(key);
    for (const key of keysOf(to)) await keyboard.down(key);
    this.walking = to;
  }

  async play(step: Step): Promise<void> {
    const { page } = this;
    if (this.acted && !['wait', 'burst', 'move'].includes(step.do)) await this.advance(ACTION_MS);
    switch (step.do) {
      case 'move':
        await this.walk(step.to);
        if (step.ms === null) break;
        await this.advance(step.ms);
        await this.walk(null);
        break;
      case 'aim':
        await page.evaluate((x, y) => window.__ver.look(x, y), step.x, step.y);
        break;
      case 'fire':
        if (step.ms === null) {
          await this.tap(() => page.mouse.click(1, 1));
          break;
        }
        await page.mouse.down();
        await this.advance(step.ms);
        await page.mouse.up();
        break;
      case 'use':
        await page.keyboard.press(`Digit${step.crop}` as KeyInput);
        await this.tap(() => page.mouse.click(1, 1, { button: 'right' }));
        break;
      case 'interact':
        await this.tap(() => page.keyboard.press('KeyE'));
        break;
      case 'dash': {
        const keys = keysOf(step.to).filter((key) => !keysOf(this.walking).includes(key));
        for (const key of keys) await page.keyboard.down(key);
        this.releases.push({ at: this.time + TAP_MS, keys });
        await this.tap(() => page.keyboard.press('Space'));
        break;
      }
      case 'wait':
        await this.advance(step.ms);
        break;
      case 'capture':
        await this.capture();
        break;
      case 'burst':
        await this.burst(step.frames, step.every, step.focus);
    }
  }

  private save(png: Uint8Array, frames?: number): void {
    const name = `${String(this.pictures.length + 1).padStart(2, '0')}.png`;
    writeFileSync(join(this.dir, name), png);
    this.pictures.push({
      archivo: name,
      ms: Math.round(this.time),
      ...(frames === undefined ? {} : { fotogramas: frames }),
    });
  }

  async capture(): Promise<void> {
    await this.page.evaluate(() => window.__ver.shown());
    this.save(await this.page.screenshot());
  }

  private async subjectOf(focus: Focus): Promise<Subject> {
    if (focus === 'mira') return this.page.evaluate(() => window.__ver.target());
    if (focus !== 'enemigo' && focus !== 'parcela') return 'player';
    const { players, enemies } = this.server.world;
    const me = players.get(0)!.mover;
    const nearest = <T extends { x: number; y: number }>(all: readonly T[]): T | undefined =>
      all.toSorted((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (focus === 'parcela') return { ...nearest(PLOTS)! };
    const enemy = nearest(enemies);
    if (!enemy) throw new Error('rafaga: no hay ningún enemigo al que seguir');
    return { x: enemy.x, y: enemy.y, enemy: enemy.id };
  }

  private async burst(frames: number, every: number, focus: Focus): Promise<void> {
    const { width, height } = this.options.size;
    const crop = focus === 'todo' ? { width, height } : CROP;
    const subject = await this.subjectOf(focus);
    const start = this.time;
    const pictures: { png: string; label: string }[] = [];
    for (let i = 0; i < frames; i++) {
      await this.advance(every);
      const at = await this.page.evaluate((s) => window.__ver.locate(s), subject);
      const fit = (centre: number, size: number, max: number): number =>
        Math.round(Math.max(0, Math.min(max - size, centre - size / 2)));
      const clip = { x: fit(at.x, crop.width, width), y: fit(at.y, crop.height, height), ...crop };
      await this.page.evaluate(() => window.__ver.shown());
      const png = await this.page.screenshot({ clip, encoding: 'base64' });
      pictures.push({ png, label: `${i + 1}  +${Math.round(this.time - start)} ms` });
    }
    const cellWidth = focus === 'todo' ? 640 : crop.width;
    const cell = { width: cellWidth, height: Math.round((crop.height * cellWidth) / crop.width) };
    const columns = Math.min(frames, Math.floor(SHEET_WIDTH / cell.width));
    const desk = await this.browser.newPage();
    try {
      this.save(Buffer.from(await desk.evaluate(joinPictures, pictures, columns, cell), 'base64'), frames);
    } finally {
      await desk.close();
    }
  }

  state(): object {
    const w = this.server.world;
    const at = (o: { x: number; y: number }) => ({ x: Math.round(o.x), y: Math.round(o.y) });
    return {
      escenario: this.options.scenario,
      webgl: this.renderer,
      ms: Math.round(this.time),
      capturas: this.pictures,
      sonidos: this.sounds,
      fase: PHASES.get(w.phase),
      día: w.day,
      noche: w.night,
      vida: Math.ceil(w.beastHp),
      comida: Math.round(w.food),
      distancia: Math.round(w.distance),
      almacén: Object.fromEntries(CROPS.map((c, i) => [c.name, w.stock[i]])),
      // How far behind the server this client is, network included.
      retrasoTicks: w.tick - this.last.tick,
      jugadores: [...w.players.values()].map((p) => ({
        id: p.id,
        ...at(p.mover),
        vida: Math.ceil(p.hp),
        caído: p.downed,
        bajas: p.kills,
      })),
      enemigos: w.enemies.map((e) => ({ tipo: ENEMIES[e.kind].name, ...at(e), vida: Math.ceil(e.hp) })),
      parcelas: w.plots.map((p) => `${STAGES.get(p.stage)}${p.stage === Stage.Empty ? '' : ` ${CROPS[p.crop].name}`}`),
    };
  }

  /** Each sound once, with how many times it played. */
  heard(): string {
    const count = new Map<string, number>();
    for (const { sonido } of this.sounds) count.set(sonido, (count.get(sonido) ?? 0) + 1);
    return [...count].map(([name, n]) => (n > 1 ? `${name}×${n}` : name)).join(' ') || 'ninguno';
  }

  summary(): string {
    const w = this.server.world;
    return `fase=${PHASES.get(w.phase)} día=${w.day} enemigos=${w.enemies.length} vida=${Math.ceil(w.beastHp)}`;
  }
}

function keysOf(to: Direction | null): KeyInput[] {
  return (to ?? '').split('').map((letter) => `Key${letter.toUpperCase()}` as KeyInput);
}

const firstLine = (error: unknown): string => (error instanceof Error ? error.message : String(error)).split('\n')[0];

export async function ver(options: Options, lab: Lab = {}): Promise<Report> {
  const started = performance.now();
  const name = options.scenario;
  const scenario = lab.scenario ?? SCENARIOS[name];
  const dir = lab.out ?? join(ROOT, '.verify/ver', name);
  // Hidden files of a run: on disk and not in /tmp, which is memory.
  const work = join(dir, '.trabajo');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });

  const problems: string[] = [];
  let opened: OpenBrowser | undefined, server: ScenarioServer | undefined, session: Session | undefined;
  try {
    const dist = lab.dist ?? join(work, 'cliente');
    if (!lab.dist) await buildClient(dist);
    server = new ScenarioServer(dist);
    const url = await server.listen();
    opened = await openBrowser(options, join(work, 'perfil'), lab.gpu);
    const { browser } = opened;
    const page = await browser.newPage();
    // Firefox ignores the size given at launch.
    await page.setViewport({ ...options.size, deviceScaleFactor: 1 });
    session = new Session(browser, page, server, options, dir);
    await session.open(url, scenario, lab.acceptSoftware ?? false);
    for (const step of options.steps) await session.play(step);
  } catch (error) {
    problems.push(firstLine(error));
    // The picture of the failure usually explains it; if even that fails, the reason above is enough.
    await session?.capture().catch(() => {});
  } finally {
    await opened?.close().catch(() => {});
    server?.close();
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }

  const consoleErrors = session?.consoleErrors ?? [],
    serverErrors = server?.errors ?? [];
  if (consoleErrors.length > 0) problems.push(`consola: ${firstLine(consoleErrors[0])}`);
  if (serverErrors.length > 0) problems.push(`servidor: ${firstLine(serverErrors[0])}`);
  writeFileSync(join(dir, 'consola.log'), (session?.console ?? []).map((l) => `${l}\n`).join(''));
  writeFileSync(join(dir, 'servidor.log'), (server?.log ?? []).map((l) => `${l}\n`).join(''));

  const ok = problems.length === 0;
  const lines = problems.map((p) => `FALLO ${name} · ${p}`);
  const played = session?.renderer && server?.world;
  if (session && played) {
    writeFileSync(
      join(dir, 'estado.json'),
      `${JSON.stringify({ semilla: scenario.seed, ...session.state() }, null, 2)}\n`,
    );
    const kind = isSoftware(session.renderer) ? 'por SOFTWARE, aceptado solo para humo en CI' : 'real';
    lines.push(
      `${ok ? 'ok ' : ''}${name} · webgl ${kind} (${session.renderer}) · semilla ${scenario.seed} · ${session.summary()} · ` +
        `${(session.time / 1000).toFixed(1)} s de juego en ${((performance.now() - started) / 1000).toFixed(1)} s`,
    );
  }
  const pictures = session?.pictures.map((p) => p.archivo).join(' ') || 'ninguna';
  lines.push(
    `capturas en ${relative(ROOT, dir)}/: ${pictures} · ${played ? `estado.json · sonidos: ${session?.heard()} · ` : ''}` +
      `consola.log (${consoleErrors.length} errores) · servidor.log (${serverErrors.length} errores)`,
  );
  return { ok, text: lines.join('\n'), dir };
}
