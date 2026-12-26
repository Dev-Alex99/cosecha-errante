import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { createServer as createSite } from 'node:http';
import { connect, createServer, type AddressInfo } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { BrowserContext, Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import { createGameServer, type GameServer } from '../packages/server/src/http.ts';
import { RoomManager, startClock } from '../packages/server/src/rooms.ts';
import { serveFile } from '../packages/server/src/static.ts';
import {
  encodeCommand,
  Upgrade,
  computeStats,
  encodeInput,
  type PlayerInput,
  type ServerMessage,
  type World,
} from '../packages/shared/src/index.ts';
import { SOFTWARE_GPU, openBrowser, type OpenBrowser } from './ver/browser.ts';
import { buildClient } from './ver/run.ts';

/** Reloading and losing the network in a real browser, with the real clock: `pnpm ver` replaces both. */
const OUT = resolve(import.meta.dirname, '../.verify/session-test');
const dist = join(OUT, 'dist');
const SIZE = { width: 640, height: 360 };
/** Generous: software graphics on a busy machine draw few frames per second. What takes 3 s is measured in net.test.ts. */
const WAIT = { timeout: 10_000 };

const STILL: PlayerInput = { seq: 0, mx: 0, my: 0, ax: 0, ay: 0, buttons: 0, crop: 0 };

let opened: OpenBrowser;

const port = (s: { address(): AddressInfo | string | null }): number => (s.address() as AddressInfo).port;

beforeAll(async () => {
  await buildClient(dist);
  // By software only where there is nothing else: it takes most of the machine.
  const gpu = process.env.CI ? SOFTWARE_GPU : undefined;
  opened = await openBrowser({ browser: 'chrome', size: SIZE }, join(OUT, 'perfil'), gpu);
}, 60_000);
afterAll(async () => {
  await opened.close();
  rmSync(OUT, { recursive: true, force: true, maxRetries: 3 });
});

/** A server and a player of its own for each test, so that they can wait at the same time. */
class Visit {
  readonly manager = new RoomManager();
  readonly server: GameServer = createGameServer(this.manager, dist);
  context!: BrowserContext;
  page!: Page;
  private readonly stopClock = startClock(() => this.manager.step());
  private readonly friends: WebSocket[] = [];
  private mutes: (() => void)[] = [];
  private readonly proxy = createServer((near) => {
    const far = connect(port(this.server.http), '127.0.0.1');
    let mute = false;
    this.mutes.push(() => (mute = true));
    near.on('data', (d) => mute || far.write(d));
    far.on('data', (d) => mute || near.write(d));
    near.on('close', () => mute || far.destroy());
    far.on('close', () => mute || near.destroy());
    for (const s of [near, far]) s.on('error', () => {});
  });

  async open(): Promise<void> {
    this.server.http.listen(0, '127.0.0.1');
    await once(this.server.http, 'listening');
    this.proxy.listen(0, '127.0.0.1');
    await once(this.proxy, 'listening');
    // A window of its own: tabs of the same one would hide each other.
    this.context = await opened.browser.createBrowserContext();
    this.page = await this.context.newPage();
    await this.page.goto(`http://127.0.0.1:${port(this.proxy)}`);
    await this.page.waitForFunction(() => !!window.__ce);
  }

  async close(): Promise<void> {
    await this.context?.close();
    for (const f of this.friends) f.close();
    this.stopClock();
    for (const ws of this.server.wss.clients) ws.terminate();
    this.server.http.close();
    this.server.http.closeAllConnections();
    this.proxy.close();
  }

  /** From then on, the connections open at that time deliver nothing, and nobody is told. */
  goMute(): void {
    for (const silence of this.mutes) silence();
    this.mutes = [];
  }

  /** Joins without a browser and returns the first answer. From then on it is there, playing still. */
  async joinRoom(code: string): Promise<ServerMessage> {
    const ws = new WebSocket(`ws://127.0.0.1:${port(this.server.http)}/ws`);
    ws.binaryType = 'arraybuffer';
    this.friends.push(ws);
    await once(ws, 'open');
    const answer = once(ws, 'message') as Promise<[MessageEvent<string>]>;
    ws.send(encodeCommand({ t: 'join', name: 'Bea', code }));
    const first = JSON.parse((await answer)[0].data) as ServerMessage;
    let seq = 0;
    ws.addEventListener('message', () => ws.send(encodeInput({ ...STILL, seq: ++seq })));
    return first;
  }

  readonly tick = (): Promise<number> => this.page.evaluate(() => window.__ce?.game?.latest?.tick ?? -1);

  /** What the player can read about the connection, if it is really on the screen. */
  readonly notice = (): Promise<string> =>
    this.page.evaluate(() => {
      const el = document.querySelector('#notice');
      return el?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? el.textContent : '';
    });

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
}

const it = test.extend<{ visit: Visit }>({
  visit: async ({ onTestFinished }, use) => {
    const visit = new Visit();
    onTestFinished(() => visit.close());
    await visit.open();
    await use(visit);
  },
});

// Most of their time is waiting for the real clock.
describe.concurrent('a real browser', { timeout: 60_000 }, () => {
  it('reloading in a full room gives the seat back, in the same place', async ({ expect, visit }) => {
    const { page } = visit;
    const { code, world } = await visit.play(3);
    await page.keyboard.down('d');
    await expect.poll(() => world.players.get(0)!.mover.x, WAIT).toBeGreaterThan(60);
    await page.keyboard.up('d');
    await expect.poll(() => world.players.get(0)!.moving, WAIT).toBe(false);
    const { x } = world.players.get(0)!.mover;
    world.players.get(0)!.upgrades = [Upgrade.Trial];
    const speed = (): Promise<number> => page.evaluate(() => window.__ce?.game?.stats.speed ?? 0);
    const upgraded = computeStats([Upgrade.Trial]).speed;
    await expect.poll(speed, WAIT).toBe(upgraded);

    await page.goto('about:blank');
    await expect.poll(() => world.players.get(0)!.absent, WAIT).toBe(true);
    expect(await visit.joinRoom(code)).toEqual({ t: 'error', reason: 'full' });
    // The browser brings back the page it had frozen, not a new one.
    await page.goBack();
    await expect.poll(() => world.players.get(0)!.absent, WAIT).toBe(false);

    await page.reload();
    await expect.poll(visit.tick, WAIT).toBeGreaterThan(0);
    expect(world.players.get(0)!.mover.x).toBe(x);
    expect([...world.players.values()].map((p) => p.absent)).toEqual([false, false, false, false]);
    expect(await speed()).toBe(upgraded);
    // And it answers to the player again.
    await page.keyboard.down('a');
    await expect.poll(() => world.players.get(0)!.mover.x, WAIT).toBeLessThan(x - 10);
    await page.keyboard.up('a');
  });

  it('on a mute network the game says so after 3 s and goes on by itself', async ({ expect, visit }) => {
    const { world } = await visit.play(1);
    await expect.poll(visit.tick, WAIT).toBeGreaterThan(0);
    visit.goMute();
    const start = performance.now();
    await expect.poll(visit.notice, WAIT).toBe('Reconectando…');
    expect(performance.now() - start).toBeGreaterThan(2500);
    const { tick: before } = world;
    await expect.poll(visit.tick, WAIT).toBeGreaterThan(before);
    expect(await visit.notice()).toBe('');
    expect(world.players.size).toBe(2);
  });

  it('the notice that the game is over stays, whatever else has something to say', async ({ expect, visit }) => {
    const { manager, page } = visit;
    const { world } = await visit.play(0);
    world.stock[0] = 1;
    await expect.poll(() => page.evaluate(() => window.__ce?.game?.latest?.stock[0]), WAIT).toBe(1);
    manager.shutdown();
    await expect.poll(visit.notice, WAIT).toContain('Recarga');
    const text = await visit.notice();
    await page.mouse.click(200, 200, { button: 'right' });
    await page.keyboard.press('KeyM');
    // Longer than any other message lasts.
    await sleep(3000);
    expect(await visit.notice()).toBe(text);
  });

  it('alone and with the tab hidden, the game waits, still connected, and goes on', async ({ expect, visit }) => {
    const { context, page, server } = visit;
    const { world } = await visit.play(0);
    await expect.poll(() => world.tick, WAIT).toBeGreaterThan(10);
    const other = await context.newPage();
    await other.bringToFront();
    await expect.poll(() => world.players.get(0)!.absent, WAIT).toBe(true);
    const { tick: stopped } = world;
    const [socket] = server.wss.clients;
    // Enough to notice if the client took the pause for a mute network.
    await sleep(4000);
    expect(world.tick).toBe(stopped);
    expect([...server.wss.clients]).toEqual([socket]);
    await page.bringToFront();
    await other.close();
    await expect.poll(() => world.players.get(0)!.absent, WAIT).toBe(false);
    await expect.poll(visit.tick, WAIT).toBeGreaterThan(stopped);
  });

  it('whoever waits alone in a room can reload without losing it', async ({ expect, visit }) => {
    const { manager, page } = visit;
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const url = page.url();
    await page.reload();
    await page.waitForSelector('#lobby[open]');
    expect(page.url()).toBe(url);
    expect(manager.rooms.size).toBe(1);
  });

  it('leaving frees the seat at once and shows the menu', async ({ expect, visit }) => {
    const { manager, page } = visit;
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const code = new URL(page.url()).searchParams.get('sala')!;
    await visit.joinRoom(code);
    await page.click('#leave');
    await expect.poll(() => manager.rooms.get(code)!.host.world.players.size, WAIT).toBe(1);
    await page.waitForFunction(() => !!window.__ce && !document.querySelector('#menu')!.hasAttribute('hidden'));
    expect(new URL(page.url()).search).toBe('');
  });

  it('from a folder of another site, it plays only if the server names that site', async ({
    expect,
    onTestFinished,
  }) => {
    const manager = new RoomManager();
    const allowedOrigins = new Set<string>();
    const games = createGameServer(manager, dist, { allowedOrigins }).http.listen(0, '127.0.0.1');
    const folder = '/juegos/cosecha';
    const site = createSite((req, res) => {
      if (req.url!.startsWith(`${folder}/`)) serveFile(req, res, hosted, req.url!.slice(folder.length));
      else res.writeHead(404).end();
    }).listen(0, '127.0.0.1');
    const stopClock = startClock(() => manager.step());
    onTestFinished(() => {
      stopClock();
      for (const s of [games, site]) {
        s.close();
        s.closeAllConnections();
      }
    });
    for (const s of [games, site]) if (!s.listening) await once(s, 'listening');
    const hosted = join(OUT, 'hosted');
    vi.stubEnv('VITE_SERVIDOR', `http://127.0.0.1:${port(games)}`);
    await buildClient(hosted);
    vi.unstubAllEnvs();

    const origin = `http://localhost:${port(site)}`;
    const page = await (await opened.browser.createBrowserContext()).newPage();
    const failed: string[] = [];
    page.on('response', (response) => response.ok() || failed.push(response.url()));
    await page.goto(`${origin}${folder}/`);
    await page.waitForFunction(() => !!window.__ce);
    await page.click('#create');
    const error = (): Promise<string> => page.$eval('#error', (el) => el.textContent);
    await expect.poll(error, WAIT).toContain('No se pudo conectar');
    expect(manager.rooms.size).toBe(0);

    allowedOrigins.add(origin);
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const [code] = manager.rooms.keys();
    expect(await page.$eval('#lobbyText', (el) => el.textContent)).toContain(`${origin}${folder}/?sala=${code}\n`);
    await page.click('#go');
    await expect.poll(() => page.evaluate(() => window.__ce?.game?.latest?.tick ?? 0), WAIT).toBeGreaterThan(5);
    expect(failed).toEqual([]);
  });
});
