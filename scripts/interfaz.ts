// Prototype of the interface (#149): its pictures and films. `node scripts/interfaz.ts [what...]`, or `--list`
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import type { Page } from 'puppeteer-core';
import { Phase } from '../packages/shared/src/index.ts';
import { ADAPTIVE } from '../packages/shared/test/strategies.ts';
import { Team } from '../packages/shared/test/strategist.ts';
import type { Scenario } from '../packages/shared/src/scenarios.ts';
import { channelsOf, wav } from './sonidos/measure.ts';
import { renderMix } from './sonidos/page.ts';
import { openBrowser } from './ver/browser.ts';
import { joinPictures } from './ver/page.ts';
import { buildClient } from './ver/run.ts';
import { ScenarioServer } from './ver/server.ts';
import { Session } from './ver/session.ts';
import { SHOTS } from './interfaz/shots.ts';

const ROOT = resolve(import.meta.dirname, '..');
export const OUT = join(ROOT, '.verify/interfaz');
const work = join(ROOT, '.verify/interfaz-trabajo');
const FPS = 30;

export interface Size {
  width: number;
  height: number;
}
const WIDE: Size = { width: 1280, height: 720 };

/** A page of the game with its clock in hand. */
export class Take {
  readonly s: Session;
  readonly page: Page;
  readonly server: ScenarioServer;
  /** Folder of the film that is being recorded, and its frames. */
  private film: {
    pipe: import('node:child_process').ChildProcess;
    file: string;
    start: number;
    frames: number;
  } | null = null;
  constructor(s: Session, page: Page, server: ScenarioServer) {
    this.s = s;
    this.page = page;
    this.server = server;
  }
  /** A team plays by itself, also the player of the page. */
  pilot(seed = 5): void {
    const w = this.server.world,
      team = new Team({ ...ADAPTIVE }, seed);
    const apply = w.applyInput.bind(w),
      step = w.step.bind(w);
    let seq = 1e6;
    w.applyInput = () => {};
    w.step = () => {
      if (w.phase === Phase.Playing)
        for (const p of w.players.values()) {
          apply(p.id, team.input(w, p, ++seq));
          const upgrade = p.offer.length > 0 ? team.upgrade(w, p) : null;
          if (upgrade !== null) w.takeUpgrade(p.id, upgrade);
        }
      step();
    };
  }
  /** Lets the time pass; every frame goes to the film if there is one. */
  async wait(ms: number, each?: (at: number) => Promise<void> | void): Promise<void> {
    if (!this.film) {
      await this.s.advance(ms);
      return;
    }
    const frames = Math.round((ms / 1000) * FPS);
    for (let i = 0; i < frames; i++) {
      await each?.((i * 1000) / FPS);
      await this.s.advance(1000 / FPS);
      await this.page.evaluate(() => window.__ver.shown());
      const png = await this.page.screenshot({ optimizeForSpeed: true });
      const { stdin } = this.film.pipe;
      if (!stdin!.write(png)) await new Promise((done) => stdin!.once('drain', done));
      this.film.frames++;
    }
  }
  async shot(name: string): Promise<void> {
    await this.page.evaluate(() => window.__ver.shown());
    writeFileSync(join(OUT, `${name}.png`), await this.page.screenshot());
    console.log(name);
  }
  /** Several moments in one sheet. */
  async sheet(
    name: string,
    frames: number,
    every: number,
    columns = 3,
    cell = { width: 480, height: 270 },
    clip?: Size & { x: number; y: number },
  ): Promise<void> {
    const pictures: { png: string; label: string }[] = [];
    for (let i = 0; i < frames; i++) {
      await this.s.advance(every);
      await this.page.evaluate(() => window.__ver.shown());
      pictures.push({
        png: await this.page.screenshot({ encoding: 'base64', ...(clip && { clip }) }),
        label: `+${Math.round((i + 1) * every)} ms`,
      });
    }
    const desk = await this.page.browser().newPage();
    writeFileSync(
      join(OUT, `${name}.png`),
      Buffer.from(await desk.evaluate(joinPictures, pictures, columns, cell), 'base64'),
    );
    await desk.close();
    console.log(name);
  }
  roll(name: string): void {
    const file = join(work, `${name}.mkv`);
    const pipe = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(FPS),
        '-c:v',
        'png',
        '-i',
        '-',
        '-c:v',
        'libx264',
        '-qp',
        '0',
        '-preset',
        'ultrafast',
        '-pix_fmt',
        'yuv444p',
        file,
      ],
      { stdio: ['pipe', 'inherit', 'inherit'] },
    );
    this.film = { pipe, file, start: this.s.time, frames: 0 };
  }
  async cut(name: string, crf = 23): Promise<void> {
    const { pipe, file, start, frames } = this.film!;
    this.film = null;
    pipe.stdin!.end();
    await new Promise((done) => pipe.once('close', done));
    const from = start / 1000,
      seconds = frames / FPS;
    // What was already sounding, and all that came after.
    const scene = this.s.heard.findLast((one) => one.what === 'scene' && one.at < from);
    const orders = this.s.heard.flatMap((one) =>
      one.what === 'refused' || (one.at < from && one !== scene) ? [] : [{ ...one, at: Math.max(0, one.at - from) }],
    );
    const sound = join(work, `${name}.wav`);
    if (orders.length > 0) {
      const wave = await this.page.evaluate(renderMix, orders, seconds, { limited: true, loops: true });
      writeFileSync(sound, wav(channelsOf(wave)));
    }
    const heard = existsSync(sound) ? ['-i', sound, '-c:a', 'aac', '-b:a', '160k'] : [];
    const made = spawnSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-i',
      file,
      ...heard,
      '-c:v',
      'libx264',
      '-crf',
      String(crf),
      '-preset',
      'slow',
      '-tune',
      'animation',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-shortest',
      join(OUT, `${name}.mp4`),
    ]);
    if (made.status !== 0) console.log(String(made.stderr));
    rmSync(file, { force: true });
    console.log(`${name}.mp4 · ${seconds.toFixed(1)} s · ${this.s.soundsText()}`);
  }
  async click(selector: string): Promise<void> {
    // The buttons may be moving.
    await this.page.$eval(selector, (el) => {
      dispatchEvent(new PointerEvent('pointerdown'));
      (el as HTMLElement).click();
    });
  }
}

export interface Shot {
  query: string;
  size?: Size;
  /** With one, it opens with the game already going. */
  scenario?: Scenario;
  run: (t: Take) => Promise<void>;
}

const args = process.argv.slice(2);
if (args.includes('--list')) {
  console.log(Object.keys(SHOTS).join('\n'));
  process.exit();
}
const wanted = Object.entries(SHOTS).filter(([name]) =>
  args.filter((a) => !a.startsWith('--')).some((a) => name.startsWith(a)),
);
mkdirSync(OUT, { recursive: true });
mkdirSync(work, { recursive: true });
await buildClient(join(work, 'cliente'));
const { browser } = await openBrowser({ browser: 'chrome', size: WIDE }, join(work, 'perfil'));
try {
  for (const [name, shot] of wanted) {
    const size = shot.size ?? WIDE;
    const server = new ScenarioServer(join(work, 'cliente'));
    const tabs = await browser.createBrowserContext();
    const page = await tabs.newPage();
    await page.setViewport({ ...size, deviceScaleFactor: 1 });
    const options = {
      scenario: 'granja',
      steps: [],
      net: null,
      browser: 'chrome',
      size,
      query: `/?${shot.query}`,
      stay: !shot.scenario,
    } as const;
    const s = new Session(browser, page, server, options, work);
    try {
      await s.open(await server.listen(), shot.scenario ?? { seed: 7, players: 1, setUp: () => {} }, false);
      await shot.run(new Take(s, page, server));
    } catch (error) {
      console.log(`FALLO ${name}: ${error instanceof Error ? error.stack : String(error)}`);
      await page.screenshot({ path: join(OUT, `fallo-${name}.png`) }).catch(() => {});
    } finally {
      for (const error of new Set([...s.consoleErrors, ...server.errors])) console.log(`error en ${name}: ${error}`);
      await tabs.close();
      server.close();
    }
  }
} finally {
  await browser.close();
}
process.exit();
