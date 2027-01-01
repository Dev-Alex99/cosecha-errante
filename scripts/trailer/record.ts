import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import type { Assets } from '../../packages/client/src/art/atlas.ts';
import type { Heard } from '../../packages/client/src/sound/player.ts';
import type { View } from '../../packages/client/src/render/view.ts';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';
import { openBrowser } from '../ver/browser.ts';
import { BIOMES, parseSteps, type Options, type Step } from '../ver/options.ts';
import { installBench } from '../ver/page.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import type { Said } from './sound.ts';
import {
  NAMES,
  momentOf,
  secondsOf,
  shotOf,
  startOf,
  type Ended,
  type Played,
  type Scened,
  type ShotName,
} from './shots.ts';

declare global {
  interface Window {
    /** What the scene that opens the game has asked to hear since the last time that it was read. */
    __said: Heard[];
    /** The scene of the end, once it has begun. */
    __last: { time: number } | null;
  }
}

export const SIZE = { width: 1920, height: 1080 };
export const FPS = 60;
const FRAME_MS = 1000 / FPS;
/** What is heard may start a little after the picture ends, and still be of that shot. */
const AFTER_MS = 100;
/** Before its piece of the scene: going there asks at once for all that was heard until then, and nothing repeats so soon. */
const LEAD_MS = 1500;

/** Nothing of the interface. The bars are those of the scene that opens the game, in every shot, with other words. */
const LOOKS = `
  #hud, .curtain p, .curtain button { visibility: hidden !important }
  .curtain::before, .curtain::after { height: 0 !important }
  #trailer { position: fixed; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; background: none; overflow: hidden; pointer-events: none; color: var(--cream) }
  #trailer::before, #trailer p { content: ''; position: absolute; inset: 0 0 auto; height: 12vh; margin: 0; background: var(--contour) }
  #trailer p { inset: auto 0 0; display: grid; place-content: center; font-size: 6.4vh; line-height: 1 }
  #trailer div { position: absolute; top: 71vh; left: 50%; translate: -50% 0; scale: 1.5; filter: drop-shadow(0 0 1px var(--contour)) drop-shadow(0 2px 4px var(--contour)) }`;

/**
 * It goes to the page as source text. What somebody has left of their life is of the interface too, but it is drawn with
 * the world, and so is the balloon of whoever plays again: the others do nothing until the first step.
 */
function dress(looks: string, words: string, tints: readonly number[]): void {
  const style = document.createElement('style'),
    bars = document.createElement('div'),
    text = document.createElement('p');
  style.textContent = looks;
  bars.id = 'trailer';
  text.textContent = words;
  bars.append(text);
  // Over the windows of the game too, whose place is over everything else.
  bars.popover = 'manual';
  document.head.append(style);
  document.body.append(bars);
  bars.showPopover();
  const { app, layers, assets } = window.__ce!.view as unknown as {
    assets: Pick<Assets, 'clip'>;
    app: { render(): void };
    layers: { fx: { children: { tint: number; visible: boolean }[] } };
  };
  const clip = assets.clip.bind(assets),
    nothing = { ...clip('player.back'), layers: {} };
  assets.clip = (name) => (name === 'player.back' ? nothing : clip(name));
  const render = app.render.bind(app);
  app.render = () => {
    for (const one of layers.fx.children) if (tints.includes(one.tint)) one.visible = false;
    render();
  };
}
/** Of the frame of a life, and of what is left in it: of a boss or a parasite, and of a player. */
const LIVES = [0x1c1226, 0xe5483f, 0x7cc254];

/** Sends each picture to a file without loss. */
function encoder(file: string): { add(picture: Uint8Array): Promise<void>; end(): Promise<void> } {
  const input = ['-f', 'image2pipe', '-c:v', 'png', '-r', String(FPS), '-i', '-'],
    output = ['-c:v', 'libx264rgb', '-qp', '0', '-preset', 'ultrafast', file];
  const child = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...input, ...output], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  const closed = once(child, 'close');
  return {
    async add(picture) {
      if (!child.stdin.write(picture)) await once(child.stdin, 'drain');
    },
    async end() {
      child.stdin.end();
      const [status] = (await closed) as [number | null];
      if (status !== 0) throw new Error(`ffmpeg no ha podido escribir ${file}`);
    },
  };
}

/** Without the picture that `pnpm ver` always leaves at the end. */
const stepsOf = (text: string): Step[] => parseSteps(text).filter((step) => step.do !== 'capture');

interface Take {
  /** Called after each frame, with how long ago the shot started. */
  seen: (ms: number) => Promise<void>;
  /** In ms. */
  long: number;
}

async function playScene(page: Page, url: string, { scene }: Scened, words: string, take: Take): Promise<Said> {
  const said: Said = [];
  await page.evaluateOnNewDocument(installBench);
  await page.goto(`${url}#escena`);
  const frame = async (ms: number): Promise<void> => {
    await page.evaluate((dt) => window.__ver.frame(dt, 0, 'all'), ms);
  };
  const until = async (ready: () => boolean, failure: string): Promise<void> => {
    for (let tries = 0; !(await page.evaluate(ready)); tries++) {
      if (tries > 600) throw new Error(failure);
      await frame(16);
      await sleep(20);
    }
  };
  await until(() => {
    const game = window.__ce as unknown as { prologue?: { film: unknown }; view: { isHidden: boolean } } | undefined;
    return !!game?.prologue?.film && !game.view.isHidden;
  }, 'la escena de entrada no llega');
  await until(() => !!(window.__ce!.sound as unknown), 'el sonido no llega');
  await page.evaluate(() => window.__ce!.sound.library.load());
  await until(() => window.__ce!.sound.library.buffers.has('entrance'), 'los sonidos de la escena no llegan');
  // The bench only listens to what was already there when the page opened, and here it arrives later.
  await page.evaluate(() => {
    window.__said = [];
    window.__ce!.sound.player.onHeard = (one) => void window.__said.push(one);
  });
  // The browser lets nothing sound before a gesture. This key does nothing else.
  await page.keyboard.press('Shift');
  await page.evaluate(dress, LOOKS, words, LIVES);
  // What there was before fades away.
  for (let i = 0; i < 90; i++) await frame(16);
  const lead = Math.min(LEAD_MS, scene * 1000);
  await page.evaluate(
    (time) => {
      (window.__ce as unknown as { prologue: { film: { time: number } } }).prologue.film.time = time;
    },
    scene - lead / 1000,
  );
  for (let i = 1; i <= Math.round((lead + take.long + AFTER_MS) / FRAME_MS); i++) {
    const at = i * FRAME_MS - lead;
    await frame(FRAME_MS);
    for (const one of await page.evaluate(() => window.__said.splice(0))) said.push({ ...one, at: at / 1000 });
    await take.seen(at);
  }
  return said;
}

async function playGame(page: Page, server: ScenarioServer, url: string, shot: Played, take: Take): Promise<Said> {
  const { on, steps, from, camera, biome, words = '' } = shot;
  const options: Options = { scenario: on, net: null, steps: stepsOf(steps), browser: 'chrome', size: SIZE };
  if (biome) options.biome = BIOMES[biome];
  const session = new Session(page.browser(), page, server, options, '');
  await session.open(url, SCENARIOS[on], false);
  await page.evaluate(dress, LOOKS, words, LIVES);
  if (camera) {
    const look = { ...camera, scale: (camera.scale * SIZE.height) / 720, still: false };
    await page.evaluate((to) => void Object.assign(window.__ce!.view, { look: to }), look);
  }
  session.paint = 'all';
  session.watch = () => take.seen(session.time - from);
  for (const step of options.steps) await session.play(step);
  await session.advance(Math.max(0, from + take.long + AFTER_MS - session.time));
  if (session.consoleErrors.length > 0) throw new Error(session.consoleErrors[0]);
  return session.heard.map((one) => ({ ...one, at: one.at - from / 1000 }));
}

/** With the letters of the game, which are in a file of their own. It goes to the page as source text. */
async function growName(): Promise<void> {
  const [place] = document.querySelector<HTMLMetaElement>('meta[name="part:letters"]')!.content.split(' ');
  const { Title } = (await import(/* @vite-ignore */ new URL(place, document.baseURI).href)) as {
    Title: new (box: HTMLElement) => { show(word: string): boolean };
  };
  const box = document.createElement('div');
  document.querySelector('#trailer')!.append(box);
  if (!new Title(box).show('Cosecha Errante')) throw new Error('el nombre no cabe');
}

async function playEnd(page: Page, server: ScenarioServer, url: string, shot: Ended, take: Take): Promise<Said> {
  const { on, steps, ends, named, words = '' } = shot;
  const options: Options = { scenario: on, net: null, steps: stepsOf(steps), browser: 'chrome', size: SIZE };
  const session = new Session(page.browser(), page, server, options, '');
  await session.open(url, SCENARIOS[on], false);
  await page.evaluate(() => {
    const view = window.__ce!.view as unknown as Pick<View, 'epilogue'>,
      { tellLast } = view.epilogue!;
    window.__last = null;
    view.epilogue = { tellLast: (...what) => (window.__last = tellLast(...what)) };
  });
  session.paint = 'all';
  for (const step of options.steps) await session.play(step);
  while (!(await page.evaluate(() => window.__last !== null))) {
    if (session.time > 20_000) throw new Error('la escena del final no llega');
    await session.advance(FRAME_MS);
  }
  await page.evaluate(dress, LOOKS, words, LIVES);
  const from = session.time + ends * 1000;
  let isNamed = !named;
  while (session.time < from + take.long + AFTER_MS) {
    const at = session.time + FRAME_MS - from;
    if (!isNamed && at >= 0) await page.evaluate(growName);
    isNamed ||= at >= 0;
    // It adds the frame by itself.
    await page.evaluate((time) => void (window.__last!.time = time), momentOf(ends + at / 1000) - FRAME_MS / 1000);
    await session.advance(FRAME_MS);
    await take.seen(at);
  }
  if (session.consoleErrors.length > 0) throw new Error(session.consoleErrors[0]);
  return session.heard.map((one) => ({ ...one, at: one.at - from / 1000 }));
}

/** Plays that shot and leaves in `dir` its pictures, without loss, and what was heard. Without `pictures`, only that. */
export async function record(name: ShotName, dist: string, dir: string, pictures = true): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const shot = shotOf(name),
    long = secondsOf(shot) * 1000,
    frames = Math.round(long / FRAME_MS);
  const server = new ScenarioServer(dist),
    url = await server.listen();
  const opened = await openBrowser({ browser: 'chrome', size: SIZE }, join(dir, 'perfil'));
  try {
    const page = await opened.tabs.newPage();
    await page.setViewport({ ...SIZE, deviceScaleFactor: 1 });
    const film = pictures ? encoder(join(dir, `${name}.mkv`)) : null;
    let taken = 0;
    const seen = async (ms: number): Promise<void> => {
      // Half a frame, for what adding them up leaves.
      if (!film || ms < -FRAME_MS / 2 || taken === frames) return;
      taken++;
      await page.evaluate(() => window.__ver.shown());
      await film.add(await page.screenshot({ optimizeForSpeed: true }));
    };
    const said =
      'scene' in shot
        ? await playScene(page, url, shot, shot.words ?? '', { seen, long })
        : 'ends' in shot
          ? await playEnd(page, server, url, shot, { seen, long })
          : await playGame(page, server, url, shot, { seen, long });
    await film?.end();
    if (film && taken !== frames) throw new Error(`${name}: ${taken} cuadros en lugar de ${frames}`);
    writeFileSync(join(dir, `${name}.json`), JSON.stringify(said));
    return `${String(NAMES.indexOf(name) + 1).padStart(2)}  ${startOf(name).toFixed(2).padStart(5)} s  ${name}`;
  } finally {
    await opened.close();
    server.close();
  }
}
