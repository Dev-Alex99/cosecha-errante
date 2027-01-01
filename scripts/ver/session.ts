import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Browser, KeyInput, Page } from 'puppeteer-core';
import { LEARNT } from '../../packages/client/src/learnt.ts';
import { LESSONS, written } from '../../packages/client/src/guide/names.ts';
import type { Heard } from '../../packages/client/src/sound/player.ts';
import {
  CROPS,
  ENEMIES,
  EnemyKind,
  PLOTS,
  Phase,
  Stage,
  isBiome,
  type BiomeId,
} from '../../packages/shared/src/index.ts';
import { biomeAhead } from '../../packages/shared/src/systems/stretches.ts';
import type { Scenario } from '../../packages/shared/src/scenarios.ts';
import { channelsOf, loudest, loudness, toDb, truePeak, wav } from '../sonidos/measure.ts';
import { renderMix } from '../sonidos/page.ts';
import { isSoftware } from './browser.ts';
import type { Direction, Focus, Options, Step } from './options.ts';
import {
  installBench,
  joinPictures,
  readRenderer,
  stopSynthesizing,
  type Paint,
  type Reply,
  type Subject,
} from './page.ts';
import type { ScenarioServer } from './server.ts';

const FRAME_MS = 1000 / 60;
/** Lets the camera and the darkness of the night reach their place before the first step. */
const SETTLE_MS = 4000;
/** A key pressed and released between two ticks would not exist for the game. */
const TAP_MS = 50;
/** What an action gets before the next step, if that step does not pass time by itself. */
const ACTION_MS = 250;
/** Around the subject of a burst, at full resolution: scaled down, the sprites could not be judged. */
const CROP = { width: 320, height: 240, up: 0 };
/** A boss is as tall as half the screen, and stands on its place. */
const BOSS_CROP = { width: 440, height: 340, up: 72 };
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

const REFUSED = {
  gap: 'repetido',
  voices: 'sin voz libre',
  late: 'tarde',
  loading: 'sin cargar',
} as const;

/** The keys do what the steps say, and whoever presses one puts the buttons of the screen away: a finger brings them back. */
const takeUp = (): void =>
  void document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));

/** A page that plays a scenario, in step with the server. */
export class Session {
  /** Runs something inside the page, as `Page.evaluate`. */
  readonly evaluate: Page['evaluate'];
  readonly console: string[] = [];
  readonly consoleErrors: string[] = [];
  readonly pictures: { archivo: string; ms: number; fotogramas?: number }[] = [];
  /** Everything that happened with the sounds, in seconds of the game. */
  readonly heard: (Heard & { at: number })[] = [];
  renderer = '';
  /** For all the frames. Null: the last one before each step. */
  paint: Paint | null = null;
  /** Nothing waits for its sounds, which are then not heard, and no wave is worked out. */
  silent = false;
  /** Whether the music and the ambience play. They follow the real clock, and not the one of the game. */
  music = true;
  /** Looks at each frame before the next one is asked for. */
  watch: (() => Promise<void>) | null = null;
  /** Game time since the first step. */
  time = 0;
  private volume: { lufs: number; máximo: number; pico: number } | null = null;
  private last: Reply = { sent: 0, tick: -1, phase: -1, heard: [], cpu: 0 };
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
    this.evaluate = page.evaluate.bind(page);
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
    if (this.silent) await page.evaluateOnNewDocument(stopSynthesizing);
    const { lessons = [] } = this.options;
    const learnt = written(new Set(LESSONS.filter((name) => !lessons.includes(name))));
    await page.evaluateOnNewDocument(([key, names]) => localStorage.setItem(key, names), [LEARNT, learnt] as const);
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
    // It downloads all of this while people play, but here time does not wait for it.
    await page.evaluate(
      async (plain, silent) => {
        const { view, sound } = window.__ce!;
        const { later } = view;
        // Nothing comes, whatever the game asks for on its way.
        if (plain && later) later.load = later.want = () => Promise.resolve();
        // Before #204, `load` was already everything.
        await Promise.all([
          plain ? null : (later?.everything?.() ?? later?.load()),
          silent ? null : sound.library.load(),
        ]);
      },
      this.options.plain ?? false,
      this.silent,
    );
    // Before the first gesture, which is what puts them to play.
    if (!this.music) await page.evaluate(() => window.__ce!.sound.library.reels.clear());
    if (isSoftware(renderer) && !acceptSoftware)
      throw new Error(`el navegador dibuja por software (${renderer}): las capturas y tiempos no valdrían`);

    await page.click('#create');
    await this.until(() => !!window.__ce?.game, 'el servidor no deja entrar en la sala');
    server.enter(scenario);
    const { biome } = this.options;
    if (biome != null) server.sail(biome);
    if (biome === null) await this.stayOut();
    else {
      const { route } = server.world,
        ahead = biomeAhead(server.world);
      // Where it goes at dawn as well: when that one arrives depends on the real clock, and two runs would not be the same.
      if (isBiome(route)) await this.bring(route);
      // From a last night, down to the valley.
      if (ahead !== null) await this.bring(ahead);
      await this.bring(server.world.biome);
    }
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
    // The music and the air of the place were already playing.
    const known = (['scene', 'air'] as const).map((kind) => this.heard.findLast(({ what }) => what === kind));
    this.heard.length = 0;
    for (const one of known) if (one) this.heard.push({ ...one, at: 0 });
  }

  /** No biome ever arrives. */
  private async stayOut(): Promise<void> {
    await this.page.evaluate(() => {
      const { countries } = window.__ce!.view;
      if (countries) countries.want = () => {};
    });
  }

  /** Brings that biome and has it painted: in the game it takes a while, but here time does not wait for it. */
  private async bring(biome: BiomeId): Promise<void> {
    if (this.options.plain) return;
    await this.page.evaluate(async (id) => {
      const { countries } = window.__ce!.view;
      if (!countries) return;
      countries.breathe = () => Promise.resolve();
      countries.want(id);
      await countries.load();
    }, biome);
  }

  /** Puppeteer's own wait uses the timers of the page in Firefox, and those only move with `frame`. */
  private async until(ready: () => boolean, failure: string): Promise<void> {
    const limit = performance.now() + 15_000;
    while (!(await this.page.evaluate(ready))) {
      if (performance.now() > limit) throw new Error(failure);
      await sleep(10);
    }
  }

  /**
   * Server, network and page move together: nobody runs ahead, whatever each one takes. Only the last frame can be looked
   * at, so only that one reaches the screen, unless `paint` says something else for all of them.
   */
  async advance(ms: number, frame = FRAME_MS, paint = this.paint): Promise<void> {
    const frames = Math.ceil(ms / frame - 1e-6);
    for (let i = 0; i < frames; i++) {
      const dt = ms / frames;
      this.time += dt;
      this.server.advance(dt);
      this.last = await this.page.evaluate(
        (d, n, how) => window.__ver.frame(d, n, how),
        dt,
        this.server.delivered,
        paint ?? (i === frames - 1 ? 'all' : 'none'),
      );
      for (const one of this.last.heard) this.heard.push({ ...one, at: this.time / 1000 });
      await this.server.receive(this.last.sent);
      await this.watch?.();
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
      case 'choose':
        await this.tap(() => page.keyboard.press(`Digit${step.crop}` as KeyInput));
        break;
      case 'upgrades':
        await this.tap(() => page.keyboard.press('KeyQ'));
        break;
      case 'pause':
        await page.keyboard.press('Escape');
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
      case 'sail':
        await this.bring(step.to);
        this.server.sail(step.to);
        break;
      case 'wait':
        await this.advance(step.ms);
        break;
      case 'capture':
        await this.capture();
        break;
      case 'burst':
        await this.burst(step.frames, step.every, step.focus);
    }
    if (this.options.touch) await page.evaluate(takeUp);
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
    if (focus === 'jugador' || focus === 'todo') return 'player';
    const { players, enemies } = this.server.world;
    const me = players.get(0)!.mover;
    const nearest = <T extends { x: number; y: number }>(all: readonly T[]): T | undefined =>
      all.toSorted((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (focus === 'parcela') return { ...nearest(PLOTS)! };
    const wanted = (kind: number): boolean => focus === 'enemigo' || kindName(kind) === focus;
    const enemy = nearest(enemies.filter(({ kind }) => wanted(kind)));
    if (!enemy)
      throw new Error(`rafaga: no hay ningún enemigo${focus === 'enemigo' ? '' : ` de tipo ${focus}`} al que seguir`);
    return { x: enemy.x, y: enemy.y, enemy: enemy.id };
  }

  private isBoss(subject: Subject): boolean {
    if (subject === 'player' || subject.enemy === undefined) return false;
    const { enemies } = this.server.world;
    return enemies.some(({ id, kind }) => id === subject.enemy && ENEMIES[kind].family === 'boss');
  }

  private async burst(frames: number, every: number, focus: Focus): Promise<void> {
    const { width, height } = this.options.size;
    const subject = await this.subjectOf(focus);
    const { up, ...crop } = focus === 'todo' ? { width, height, up: 0 } : this.isBoss(subject) ? BOSS_CROP : CROP;
    const start = this.time;
    const pictures: { png: string; label: string }[] = [];
    for (let i = 0; i < frames; i++) {
      await this.advance(every);
      const at = await this.page.evaluate((s) => window.__ver.locate(s), subject);
      const fit = (centre: number, size: number, max: number): number =>
        Math.round(Math.max(0, Math.min(max - size, centre - size / 2)));
      const clip = { x: fit(at.x, crop.width, width), y: fit(at.y - up, crop.height, height), ...crop };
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
      volumen: this.volume,
      sonidos: this.sounds(),
      descartados: this.refused(),
      sinHacer: this.unmade(),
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
        ausente: p.absent,
        bajas: p.kills,
      })),
      enemigos: w.enemies.map((e) => ({ tipo: ENEMIES[e.kind].name, ...at(e), vida: Math.ceil(e.hp) })),
      parcelas: w.plots.map((p) => `${STAGES.get(p.stage)}${p.stage === Stage.Empty ? '' : ` ${CROPS[p.crop].name}`}`),
    };
  }

  /** Mixes again, with the mixer of the game, everything that was heard, and leaves it in a file to listen to it. */
  async saveSound(): Promise<void> {
    if (!this.heard.some(({ what }) => what === 'voice')) return;
    const orders = this.heard.filter((one) => one.what !== 'refused');
    const wave = await this.page.evaluate(renderMix, orders, this.time / 1000 + 1, { limited: true, loops: true });
    const channels = channelsOf(wave);
    writeFileSync(join(this.dir, 'sonido.wav'), wav(channels));
    this.volume = {
      lufs: tenth(loudness(channels)),
      máximo: tenth(loudest(channels)),
      pico: tenth(truePeak(channels)),
    };
  }

  /** What was heard, with its level, before the volume of the settings, and where from: -1 is the left. */
  private sounds(): { ms: number; sonido: string; db: number; lado: number; cortado?: number }[] {
    const stops = new Map(this.heard.flatMap((one) => (one.what === 'stop' ? [[one.id, one.at]] : [])));
    return this.heard.flatMap((one) => {
      if (one.what !== 'voice') return [];
      const { id, gain, pan } = one.voice,
        stop = stops.get(id);
      return {
        ms: Math.round(one.at * 1000),
        sonido: one.name,
        db: tenth(toDb(gain)),
        lado: Math.round(pan * 100) / 100,
        ...(stop === undefined ? {} : { cortado: Math.round(stop * 1000) }),
      };
    });
  }

  private refused(): { ms: number; sonido: string; motivo: string }[] {
    return this.heard.flatMap((one) =>
      one.what === 'refused' && one.why !== 'unmade'
        ? { ms: Math.round(one.at * 1000), sonido: one.name, motivo: REFUSED[one.why] }
        : [],
    );
  }

  /** The sounds that were needed and that nobody has made yet, with how many times. */
  private unmade(): Record<string, number> {
    return count(this.heard.flatMap((one) => (one.what === 'refused' && one.why === 'unmade' ? one.name : [])));
  }

  /** Each sound once, with how many times it played. */
  soundsText(): string {
    const list = (counted: Record<string, number>): string =>
      Object.entries(counted)
        .map(([name, n]) => (n > 1 ? `${name}×${n}` : name))
        .join(' ');
    const played = list(count(this.sounds().map(({ sonido }) => sonido))) || 'ninguno',
      unmade = list(this.unmade());
    return played + (unmade && ` · sin hacer: ${unmade}`);
  }

  summary(): string {
    const w = this.server.world;
    return `fase=${PHASES.get(w.phase)} día=${w.day} enemigos=${w.enemies.length} vida=${Math.ceil(w.beastHp)}`;
  }
}

const kindName = (kind: number): string | undefined =>
  Object.entries(EnemyKind)
    .find(([, id]) => id === kind)?.[0]
    .toLowerCase();

function count(names: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const name of names) out[name] = (out[name] ?? 0) + 1;
  return out;
}

const tenth = (value: number): number => Math.round(value * 10) / 10;

function keysOf(to: Direction | null): KeyInput[] {
  return (to ?? '').split('').map((letter) => `Key${letter.toUpperCase()}` as KeyInput);
}
