import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from 'puppeteer-core';
import type { RecordedSet } from '../../packages/client/src/sound/library.ts';
import type { SoundName } from '../../packages/client/src/sound/sounds.ts';
import { Voices, type Ask } from '../../packages/client/src/sound/voices.ts';
import { SOFTWARE_GPU, openBrowser, type OpenBrowser } from '../ver/browser.ts';
import type { BrowserName } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { stopPainting } from '../ver/page.ts';
import { ScenarioServer } from '../ver/server.ts';
import { channelsOf } from './measure.ts';
import { openLibrary, readFile, renderMix, type Loaded, type Order } from './page.ts';

const WORK = resolve(import.meta.dirname, '../../.verify/sonidos');

/** Something to ask for, and when, in seconds. */
export type Request = [at: number, name: SoundName, ask?: Ask];

export interface Mix {
  channels: Float32Array[];
  /** Part of a processor core it would take while playing, from 0 to 1. */
  load: number;
}

/** The sound of the game in a real browser, without playing: it mixes as fast as it can and gives back the wave. */
export class SoundLab {
  loaded!: Loaded;
  page!: Page;
  opened!: OpenBrowser;
  url = '';
  private server!: ScenarioServer;
  private own = false;

  async open(browser: BrowserName = 'chrome'): Promise<void> {
    rmSync(WORK, { recursive: true, force: true });
    mkdirSync(WORK, { recursive: true });
    const dist = join(WORK, 'cliente');
    await buildClient(dist);
    const gpu = process.env.CI ? SOFTWARE_GPU : undefined;
    const size = { width: 640, height: 360 };
    await this.enter(await openBrowser({ browser, size }, join(WORK, 'perfil'), gpu), dist, null);
    this.own = true;
  }

  /** Instead of `open`: in a browser already open, with a client already built. */
  async enter(opened: OpenBrowser, dist: string, set: RecordedSet | null): Promise<void> {
    this.opened = opened;
    this.server = new ScenarioServer(dist);
    this.url = await this.server.listen();
    this.page = await opened.tabs.newPage();
    if (process.env.CI) await this.page.evaluateOnNewDocument(stopPainting);
    await this.page.goto(this.url);
    await this.page.waitForFunction(() => !!window.__ce);
    await this.use(set);
  }

  /** From here on it measures the sounds of the game, or those of that set. */
  async use(set: RecordedSet | null): Promise<void> {
    this.loaded = await this.page.evaluate(openLibrary, set);
  }

  async close(): Promise<void> {
    await this.opened?.close().catch(() => {});
    this.server?.close();
    if (this.own) rmSync(WORK, { recursive: true, force: true, maxRetries: 3 });
  }

  async file(name: string): Promise<Float32Array[]> {
    return channelsOf(await this.page.evaluate(readFile, name));
  }

  /** Decides what is heard of all that is asked for, as the game does. */
  orders(requests: readonly Request[]): Order[] {
    const voices = new Voices();
    return requests
      .toSorted(([a], [b]) => a - b)
      .flatMap(([at, name, ask]) => {
        const sound = this.loaded.sounds[name];
        const answer = sound && voices.ask(name, sound, at, ask);
        if (!answer) return [];
        const { cut, voice } = answer;
        return [
          ...cut.map((id): Order => ({ at, what: 'stop', id })),
          ...(voice ? [{ at, what: 'voice', voice } satisfies Order] : []),
        ];
      });
  }

  async mix(orders: Order[], seconds: number, { limited = true, loops = false } = {}): Promise<Mix> {
    const wave = await this.page.evaluate(renderMix, orders, seconds, { limited, loops });
    return { channels: channelsOf(wave), load: wave.took / 1000 / seconds };
  }
}

/** The same orders with only some of the voices heard. The rest go down because of them all the same. */
export const only = (orders: readonly Order[], keep: (order: Order & { what: 'voice' }) => boolean): Order[] =>
  orders.map((order) =>
    order.what === 'voice' && !keep(order) ? { ...order, voice: { ...order.voice, gain: 0 } } : order,
  );
