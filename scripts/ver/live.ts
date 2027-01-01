import { once } from 'node:events';
import type { RequestListener, ServerResponse } from 'node:http';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Browser, BrowserContext, NewDocumentScriptEvaluation, Page } from 'puppeteer-core';
import { RETRIES } from '../../packages/client/src/download.ts';
import { ALL, LEARNT } from '../../packages/client/src/learnt.ts';
import { createGameServer, type GameServer } from '../../packages/server/src/http.ts';
import { RoomManager, startClock } from '../../packages/server/src/rooms.ts';
import { NO_VILLAGES } from '../../packages/server/src/villages.ts';
import {
  Building,
  SEAT_GRACE_MS,
  encodeCommand,
  type ClientMessage,
  encodeInput,
  type PlayerInput,
  type ServerMessage,
  type World,
} from '../../packages/shared/src/index.ts';
import { unwatched } from './browser.ts';
import { stopSynthesizing } from './page.ts';

const STILL: PlayerInput = { seq: 0, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 };

export const portOf = (s: { address(): AddressInfo | string | null }): number => (s.address() as AddressInfo).port;

/**
 * The game as people have it: the real server, a network that can fail and a browser, all of them with the real clock.
 * `pnpm ver` replaces the three to give the same pictures every time; this is for what happens between them.
 *
 *     const live = new Live(browser, dist);   // `dist` comes from buildClient, `browser` from openBrowser
 *     await live.open();
 *     const { world } = await live.play(1);   // in a room with one more person
 *     live.mute();
 *     await expect.poll(live.notice).toBe('Reconectando…');
 *     await live.close();
 */
export class Live {
  /** How far ahead of the real one the clock of the rooms is: see `later`. */
  private ahead = 0;
  readonly manager: RoomManager;
  readonly server: GameServer;
  context!: BrowserContext;
  page!: Page;
  readonly browser: Browser;
  /**
   * Whoever opens the page still has to learn how to play. If not, the beast has nothing to teach: what it says and its
   * root are drawn in each frame, and in CI the processor draws all the pages that are open at once. See `forget`.
   */
  isBeginner = false;
  /** The test listens to what sounds. If not, no wave is worked out: in CI that was one fifth of all their time. */
  isHeard = false;
  private knows: NewDocumentScriptEvaluation | null = null;
  private readonly stopClock = startClock(() => this.manager.step());
  private readonly friends: WebSocket[] = [];
  private readonly wires = new Set<{ near: Socket; far: Socket; mute: boolean }>();
  private down = false;
  private isClosing = false;
  private readonly errands: Promise<void>[] = [];
  private readonly wrongs: unknown[] = [];
  private readonly proxy = createServer((near) => {
    if (this.down) {
      near.destroy();
      return;
    }
    const far = connect(portOf(this.server.http), '127.0.0.1');
    const wire = { near, far, mute: false };
    this.wires.add(wire);
    near.on('data', (d) => {
      if (wire.mute) return;
      // What a machine answers about a connection it no longer has.
      if (far.destroyed) near.resetAndDestroy();
      else far.write(d);
    });
    far.on('data', (d) => wire.mute || near.write(d));
    near.on('close', () => {
      this.wires.delete(wire);
      if (!wire.mute) far.destroy();
    });
    far.on('close', () => wire.mute || near.destroy());
    for (const s of [near, far]) s.on('error', () => {});
  });

  /** `villages`: where those of the groups are kept, for whoever wants to come back another day. */
  constructor(browser: Browser, dist: string, villages = NO_VILLAGES) {
    this.browser = browser;
    this.manager = new RoomManager(() => Date.now() + this.ahead, undefined, undefined, villages);
    this.server = createGameServer(this.manager, dist);
  }

  /**
   * `prepare`: with the page still empty, for whoever wants to see all that it asks for. `parts`: the test access comes
   * with the menu, and not when all the code has arrived.
   */
  async open(prepare?: (page: Page) => Promise<void>, parts = false): Promise<void> {
    this.server.http.listen(0, '127.0.0.1');
    await once(this.server.http, 'listening');
    this.proxy.listen(0, '127.0.0.1');
    await once(this.proxy, 'listening');
    // A window of its own: tabs of the same one would hide each other.
    this.context = await this.browser.createBrowserContext();
    this.page = await unwatched(await this.context.newPage());
    if (!this.isBeginner)
      this.knows = await this.page.evaluateOnNewDocument(
        ([key, all]) => location.protocol.startsWith('http') && localStorage.setItem(key, all),
        [LEARNT, ALL] as const,
      );
    if (!this.isHeard) await this.page.evaluateOnNewDocument(stopSynthesizing);
    await prepare?.(this.page);
    await this.page.goto(`http://127.0.0.1:${portOf(this.proxy)}${parts ? '#partes' : ''}`);
    await loaded(this.page);
  }

  /**
   * Does something in the page that the test does not wait for, such as when a request comes. What goes wrong with it makes
   * the test fail when it ends; but the page does not close halfway through, and then nothing starts.
   */
  meanwhile(errand: (page: Page) => Promise<unknown>): void {
    if (!this.isClosing)
      this.errands.push(
        errand(this.page).then(
          () => {},
          (error) => void this.wrongs.push(error),
        ),
      );
  }

  async close(): Promise<void> {
    this.isClosing = true;
    await Promise.all(this.errands);
    await this.shut();
    if (this.wrongs.length > 0) throw this.wrongs[0];
  }
  private async shut(): Promise<void> {
    await this.context?.close();
    for (const f of this.friends) f.close();
    this.stopClock();
    for (const ws of this.server.wss.clients) ws.terminate();
    this.server.http.close();
    this.server.http.closeAllConnections();
    for (const { near } of this.wires) near.destroy();
    this.proxy.close();
  }

  /** With the page already open: it opens again for somebody who has never played. */
  async forget(): Promise<void> {
    await this.page.removeScriptToEvaluateOnNewDocument(this.knows!.identifier);
    await this.page.evaluate((key) => localStorage.removeItem(key), LEARNT);
    await this.page.reload();
    await loaded(this.page);
  }

  /** From then on, whatever the page asks for goes first to `meet`, which answers it or gives it, then or later. */
  meet(meet: (path: string, answer: ServerResponse, give: () => void) => void): void {
    const { http } = this.server;
    const [serve] = http.listeners('request') as RequestListener[];
    http.removeAllListeners('request');
    http.on('request', (req, res) => meet((req.url ?? '/').split('?')[0], res, () => serve(req, res)));
  }

  /** From then on the server has nothing of the version that is open, until the page is asked for again. */
  publish(): { reloads: () => number } {
    let reloads = 0;
    this.meet((path, answer, give) => {
      if (path === '/') reloads++;
      if (reloads === 0 && path.startsWith('/assets/')) answer.writeHead(404).end();
      else give();
    });
    return { reloads: () => reloads };
  }

  /** From then on, the connections open at that time deliver nothing, and nobody is told. New ones work. */
  mute(): void {
    for (const wire of this.wires) wire.mute = true;
  }

  /** Breaks the connections of the page and refuses new ones, until `reconnect`. */
  cut(): void {
    this.down = true;
    for (const { near, far } of this.wires) for (const s of [near, far]) s.destroy();
  }
  reconnect(): void {
    this.down = false;
  }

  /** The rooms take that time for gone, with what the server does every few seconds. The game does not move. */
  later(ms: number): void {
    this.ahead += ms;
    this.manager.sweep();
  }

  /**
   * The computer of the player goes to sleep: the page stops and its connection says nothing more. The server finds out
   * when two calls in a row get no answer, and then the seat waits its time in vain. Ends with the seat already gone.
   */
  async sleepPastTheSeat(): Promise<() => Promise<void>> {
    this.mute();
    const wake = await this.freeze();
    this.server.checkAlive();
    // Whoever is awake answers.
    await sleep(100);
    this.server.checkAlive();
    await sleep(100);
    this.later(SEAT_GRACE_MS + 1);
    return async () => {
      for (const wire of this.wires) wire.mute = false;
      await wake();
    };
  }

  /**
   * Stops the page as Chrome does with a tab nobody looks at: no timers, no frames, and its connection closed. Returns
   * what brings it back. Only in Chrome.
   */
  async freeze(): Promise<() => Promise<void>> {
    // Chrome only freezes what is hidden, and a page hidden in any other way would stay so when it wakes up.
    const cover = await this.context.newPage();
    await cover.bringToFront();
    const session = await this.page.createCDPSession();
    await session.send('Page.setWebLifecycleState', { state: 'frozen' });
    return async () => {
      await session.send('Page.setWebLifecycleState', { state: 'active' });
      await this.page.bringToFront();
      await cover.close();
      await session.detach();
    };
  }

  /**
   * Nobody waits the seconds that the game waits before it asks again for a file. Only those: with every wait of the same
   * length, what the game says for 8 s was gone before anybody could read it.
   */
  async hurry(): Promise<void> {
    await this.page.evaluate(
      (rests) => {
        const { view, sound } = window.__ce!;
        for (const later of [view.later!, view.countries!.later]) later.rests = rests;
        sound.library.later['rests'] = rests;
      },
      RETRIES.map((ms) => ms / 20),
    );
  }

  /** What grows is whole from the start: a key does what it says, and does not only complete it. */
  calm(): Promise<void> {
    return this.page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  }

  /** At the end of a journey, once something can be chosen: the key that starts another one. */
  async playAgain(): Promise<void> {
    await this.page.waitForSelector('#lobby.ready');
    await this.page.keyboard.press('Enter');
    await this.page.waitForSelector('#lobby:not([open])');
  }

  /** What "Duplicate tab" does: another page at the same address that believes it has the same seat. */
  async duplicate(): Promise<Page> {
    const opened = once(this.page as unknown as EventTarget, 'popup') as Promise<Page[]>;
    await this.page.evaluate(() => void window.open(location.href));
    const [page] = await opened;
    await unwatched(page);
    await loaded(page);
    return page;
  }

  /** A room that somebody without a browser has made, and its code. */
  async friendsRoom(): Promise<string> {
    const answer = await this.enter({ t: 'create', name: 'Bea' });
    if (answer.t !== 'welcome') throw new Error(JSON.stringify(answer));
    return answer.code;
  }

  /** The last of those without a browser goes away for good. */
  leaveLast(): void {
    this.leaves(this.friends.length - 1);
  }
  /** The same, for any of them, from the first. */
  leaves(which: number): void {
    this.friends.splice(which, 1)[0]?.send(encodeCommand({ t: 'leave' }));
  }

  /** Joins without a browser and returns the first answer. From then on it is there, playing still. */
  joinRoom(code: string, name = 'Bea'): Promise<ServerMessage> {
    return this.enter({ t: 'join', name, code });
  }

  private async enter(hello: ClientMessage): Promise<ServerMessage> {
    const ws = new WebSocket(`ws://127.0.0.1:${portOf(this.server.http)}/ws`);
    ws.binaryType = 'arraybuffer';
    this.friends.push(ws);
    await once(ws, 'open');
    const answer = once(ws, 'message') as Promise<[MessageEvent<string>]>;
    ws.send(encodeCommand(hello));
    const first = JSON.parse((await answer)[0].data) as ServerMessage;
    let seq = 0;
    ws.addEventListener('message', () => ws.send(encodeInput({ ...STILL, seq: ++seq })));
    return first;
  }

  /** The page creates a room and starts the game, with as many others as asked. */
  async play(others: number): Promise<{ code: string; world: World }> {
    const { page } = this;
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const code = new URL(page.url()).searchParams.get('sala')!;
    for (let i = 0; i < others; i++) await this.joinRoom(code);
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    return { code, world: this.manager.rooms.get(code)!.host.world };
  }

  readonly tick = (): Promise<number> => tickOf(this.page);
  readonly notice = (): Promise<string> => noticeOf(this.page);

  /**
   * Writes down every notice from now on, also those that come and go between two looks at the page: on a busy machine
   * one look can take longer than the shortest of them lasts.
   */
  async watchNotices(): Promise<() => Promise<string[]>> {
    const seen = await this.page.evaluateHandle(() => {
      const notices: string[] = [];
      const el = document.querySelector('#notice')!;
      new MutationObserver(() => {
        if (el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) notices.push(el.textContent);
      }).observe(el, { childList: true });
      return notices;
    });
    return () => seen.evaluate((notices) => notices);
  }

  /** What is left of the notice once the player has pressed what makes the game say something else, and that has gone. */
  async noticeAfterKeys(): Promise<string> {
    const { page } = this;
    // It lasts a second, and on a busy machine the first look can come later: it is written down.
    const said = await page.evaluateHandle(() => {
      const el = document.querySelector('#banner')!,
        texts: string[] = [];
      new MutationObserver(() => el.classList.contains('show') && texts.push(el.textContent)).observe(el, {
        attributes: true,
        childList: true,
      });
      return texts;
    });
    await page.mouse.click(200, 200, { button: 'right' });
    await page.keyboard.press('KeyM');
    await page.waitForFunction((texts) => texts.length > 0, {}, said);
    await page.waitForSelector('#banner:not(.show)');
    return this.notice();
  }
}

/** Last tick the page knows, or -1. */
export const tickOf = (page: Page): Promise<number> => page.evaluate(() => window.__ce?.game?.latest?.tick ?? -1);

/** What the player can read about the connection, if it is really on the screen. */
export const noticeOf = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const el = document.querySelector('#notice');
    return el?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? el.textContent : '';
  });

const UP = { level: 1, given: [], relic: false } as const;
/** The workshop and the inn, as if the team had just raised them, wherever they are. */
export function raiseBoth(world: World): void {
  const { village } = world;
  world.village = {
    ...village,
    works: { ...village.works, [Building.Workshop]: UP, [Building.Inn]: UP },
  };
}

/** As `hurry`, for the code that arrives apart. What was already waiting ends its wait. */
export async function hurryParts(page: Page): Promise<void> {
  const rests = RETRIES.map((ms) => ms / 20);
  // A reload makes others, with the waits of the game: whoever presses a button in the menu of an old version causes one.
  await page.evaluateOnNewDocument(shorten, rests);
  await page.evaluate(shorten, rests);
}
/** In the page. The last of them is there once the code of a game is. */
function shorten(rests: readonly number[]): void {
  const soon = (): void => {
    const parts = window.__ce?.parts ?? [];
    for (const later of parts) (later as { rests: readonly number[] }).rests = rests;
    if (parts.length < 3) setTimeout(soon, 10);
  };
  soon();
}

/** Until the game answers to the player. */
export async function loaded(page: Page): Promise<void> {
  await page.waitForFunction(() => !!window.__ce);
}
