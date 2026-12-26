import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Page } from 'puppeteer-core';
import type { RecordedSet } from '../../packages/client/src/sound/library.ts';
import type { SoundName } from '../../packages/client/src/sound/sounds.ts';
import { Voices, type Ask } from '../../packages/client/src/sound/voices.ts';
import { SOFTWARE_GPU, openBrowser, type OpenBrowser } from '../ver/browser.ts';
import type { BrowserName } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { channelsOf } from './measure.ts';
import { openLibrary, readFile, renderMix, type Loaded, type Order } from './page.ts';

const ROOT = resolve(import.meta.dirname, '../..');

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
  private readonly work: string;
  private readonly dist: string | null;

  /** `dist`: a client already built with `buildClient`. */
  constructor(work = join(ROOT, '.verify/sonidos'), dist: string | null = null) {
    this.work = work;
    this.dist = dist;
  }

  async open(browser: BrowserName = 'chrome', set: RecordedSet | null = null): Promise<void> {
    rmSync(this.work, { recursive: true, force: true });
    mkdirSync(this.work, { recursive: true });
    const dist = this.dist ?? join(this.work, 'cliente');
    if (!this.dist) await buildClient(dist);
    this.server = new ScenarioServer(dist);
    this.url = await this.server.listen();
    const size = { width: 640, height: 360 };
    this.opened = await openBrowser(
      { browser, size },
      join(this.work, 'perfil'),
      process.env.CI ? SOFTWARE_GPU : undefined,
    );
    this.page = await this.opened.browser.newPage();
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
    rmSync(this.work, { recursive: true, force: true, maxRetries: 3 });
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
