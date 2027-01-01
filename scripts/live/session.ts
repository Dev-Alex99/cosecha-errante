import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { createServer as createSite } from 'node:http';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, test, vi } from 'vitest';
import { createGameServer } from '../../packages/server/src/http.ts';
import { ABSENT_AFTER_MS, RoomManager, startClock } from '../../packages/server/src/rooms.ts';
import { serveFile } from '../../packages/server/src/static.ts';
import { SEAT_GRACE_MS, Upgrade, computeStats } from '../../packages/shared/src/index.ts';
import { unwatched, type OpenBrowser } from '../ver/browser.ts';
import { Live, loaded, portOf, tickOf } from '../ver/live.ts';
import { buildClient } from '../ver/run.ts';
import { browserFor, sharedClient } from '../ver/shared.ts';

/** Reloading and losing the network in a real browser, with the real clock: `pnpm ver` replaces both. */
const OUT = resolve(import.meta.dirname, '../../.verify/session-test');
/** `NAVEGADOR=firefox pnpm test scripts/live.test.ts -t 'a real browser'`: slower, so `verify` only uses Chrome. */
const BROWSER = process.env.NAVEGADOR === 'firefox' ? 'firefox' : 'chrome';

let opened: OpenBrowser, dist: string;

beforeAll(async () => {
  dist = await sharedClient();
  opened = await browserFor(BROWSER);
}, 60_000);
afterAll(async () => {
  await opened.close();
  rmSync(OUT, { recursive: true, force: true, maxRetries: 3 });
});

// A server and a player of its own for each test, so that they can wait at the same time.
const it = test.extend<{ live: Live }>({
  live: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open();
    await use(live);
  },
});

// Most of their time is waiting for the real clock. In Firefox all the pages share a window and would hide each other.
const together = BROWSER === 'chrome' ? describe.concurrent : describe;
together('a real browser', { timeout: 60_000 }, () => {
  it('reloading in a full room gives the seat back, in the same place', async ({ expect, live }) => {
    const { page } = live;
    const { code, world } = await live.play(3);
    await page.keyboard.down('d');
    await expect.poll(() => world.players.get(0)!.mover.x).toBeGreaterThan(60);
    await page.keyboard.up('d');
    await expect.poll(() => world.players.get(0)!.moving).toBe(false);
    const { x } = world.players.get(0)!.mover;
    world.players.get(0)!.upgrades = [Upgrade.Trial];
    const speed = (): Promise<number> => page.evaluate(() => window.__ce?.game?.stats.speed ?? 0);
    const upgraded = computeStats([Upgrade.Trial]).speed;
    await expect.poll(speed).toBe(upgraded);

    await page.goto('about:blank');
    await expect.poll(() => world.players.get(0)!.absent).toBe(true);
    expect(await live.joinRoom(code)).toEqual({ t: 'error', reason: 'full' });
    // The browser brings back the page it had frozen, not a new one.
    await page.goBack();
    await expect.poll(() => world.players.get(0)!.absent).toBe(false);

    await page.reload();
    await expect.poll(live.tick).toBeGreaterThan(0);
    expect(world.players.get(0)!.mover.x).toBe(x);
    expect([...world.players.values()].map((p) => p.absent)).toEqual([false, false, false, false]);
    expect(await speed()).toBe(upgraded);
    // And it answers to the player again.
    await page.keyboard.down('a');
    await expect.poll(() => world.players.get(0)!.mover.x).toBeLessThan(x - 10);
    await page.keyboard.up('a');
  });

  it('on a mute network the game says so after 3 s and goes on by itself', async ({ expect, live }) => {
    const { world } = await live.play(1);
    await expect.poll(live.tick).toBeGreaterThan(0);
    const notices = await live.watchNotices();
    live.mute();
    const start = performance.now();
    await expect.poll(notices).toContain('Reconectando…');
    expect(performance.now() - start).toBeGreaterThan(2500);
    const { tick: before } = world;
    await expect.poll(live.tick).toBeGreaterThan(before);
    expect(await live.notice()).toBe('');
    expect(world.players.size).toBe(2);
  });

  it('after a cut the game goes back to its seat by itself', async ({ expect, live }) => {
    const { world } = await live.play(1);
    live.cut();
    await expect.poll(live.notice).toBe('Reconectando…');
    // The page can notice the cut before the server does.
    await expect.poll(() => world.players.get(0)!.absent).toBe(true);
    live.reconnect();
    await expect.poll(live.notice).toBe('');
    await expect.poll(() => world.players.get(0)!.absent).toBe(false);
    expect(world.players.size).toBe(2);
  });

  it('with the same seat in two tabs, the last one plays and the other says why it stopped', async ({
    expect,
    live,
  }) => {
    const { world } = await live.play(1);
    const second = await live.duplicate();
    await expect.poll(live.notice).toContain('otra pestaña');
    // Whoever goes back to look at it: a tab that nobody sees gets no keys.
    await live.page.bringToFront();
    expect(await live.noticeAfterKeys()).toContain('otra pestaña');
    await second.bringToFront();
    const { tick } = world;
    await expect.poll(() => tickOf(second)).toBeGreaterThan(tick);
    expect(world.players.size).toBe(2);
  });

  it.skipIf(BROWSER === 'firefox')(
    'a computer that slept longer than its seat is told so, and can go back in',
    async ({ expect, live }) => {
      const { page } = live;
      const { code, world } = await live.play(1);
      await expect.poll(live.tick).toBeGreaterThan(0);
      const wake = await live.sleepPastTheSeat();
      expect(world.players.has(0)).toBe(false);
      await wake();
      await expect.poll(live.notice).toBe('Tu asiento ya no está. Recarga la página para entrar otra vez.');
      expect(await live.noticeAfterKeys()).toContain('Recarga');

      await page.reload();
      await loaded(page);
      expect(await page.$eval('#code', (el) => (el as HTMLInputElement).value)).toBe(code);
      await page.click('#play [type=submit]');
      await expect.poll(live.tick).toBeGreaterThan(0);
      expect([...world.players.values()].map((p) => p.absent)).toEqual([false, false]);
    },
  );

  it.skipIf(BROWSER === 'firefox')(
    'a page that rested longer than its seat, with the network on, goes on where it was',
    async ({ expect, live }) => {
      const { world } = await live.play(1);
      await expect.poll(live.tick).toBeGreaterThan(0);
      const wake = await live.freeze();
      // What was on its way has arrived, and from here on it is silent.
      await sleep(200);
      live.later(ABSENT_AFTER_MS);
      await expect.poll(() => world.players.get(0)!.absent).toBe(true);
      live.later(2 * SEAT_GRACE_MS);
      const { tick } = world;
      await wake();
      await expect.poll(live.tick).toBeGreaterThan(tick);
      await expect.poll(() => world.players.get(0)!.absent).toBe(false);
      expect(await live.notice()).toBe('');
    },
  );

  it('the notice that the game is over stays, whatever else has something to say', async ({ expect, live }) => {
    const { manager, page } = live;
    const { world } = await live.play(0);
    world.stock[0] = 1;
    await expect.poll(() => page.evaluate(() => window.__ce?.game?.latest?.stock[0])).toBe(1);
    manager.shutdown();
    await expect.poll(live.notice).toContain('Recarga');
    const text = await live.notice();
    expect(await live.noticeAfterKeys()).toBe(text);
  });

  it('what a test leaves the page doing ends before it closes, and is told if it goes wrong', async ({ expect }) => {
    const other = new Live(opened.browser, dist),
      ends: string[] = [];
    await other.open();
    other.meanwhile(async (page) => {
      await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 200)));
      ends.push('whole');
      // As a request that comes while it closes.
      other.meanwhile(async () => ends.push('late'));
    });
    other.meanwhile((page) => page.evaluate(() => Promise.reject(new Error('mine'))));
    await expect(other.close()).rejects.toThrow('mine');
    expect(ends).toEqual(['whole']);
  });

  // Firefox still gives a hidden page a frame after 1, 2, 4, 8... seconds.
  it('alone and with the tab hidden, the game waits, still connected, and goes on', async ({ expect, live }) => {
    const { context, page, server } = live;
    const { world } = await live.play(0);
    await expect.poll(() => world.tick).toBeGreaterThan(10);
    const other = await context.newPage();
    await other.bringToFront();
    // What was on its way has arrived. The server need not wait to miss them: any input from here on brings them back.
    await sleep(200);
    live.later(ABSENT_AFTER_MS);
    await expect.poll(() => world.players.get(0)!.absent).toBe(true);
    const { tick: stopped } = world;
    const [socket] = server.wss.clients;
    // Enough to notice if the client took the pause for a mute network.
    await sleep(3300);
    expect([world.tick, world.players.get(0)!.absent]).toEqual([stopped, true]);
    expect([...server.wss.clients]).toEqual([socket]);
    await page.bringToFront();
    await other.close();
    await expect.poll(() => world.players.get(0)!.absent).toBe(false);
    await expect.poll(live.tick).toBeGreaterThan(stopped);
    const { x } = world.players.get(0)!.mover;
    await page.keyboard.down('d');
    await expect.poll(() => world.players.get(0)!.mover.x).toBeGreaterThan(x + 10);
    await page.keyboard.up('d');
  });

  it('whoever waits alone in a room can reload without losing it', async ({ expect, live }) => {
    const { manager, page } = live;
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const url = page.url();
    await page.reload();
    await page.waitForSelector('#lobby[open]');
    expect(page.url()).toBe(url);
    expect(manager.rooms.size).toBe(1);
  });

  it('leaving frees the seat at once and shows the menu', async ({ expect, live }) => {
    const { manager, page } = live;
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const code = new URL(page.url()).searchParams.get('sala')!;
    await live.joinRoom(code);
    await page.click('#leave');
    await expect.poll(() => manager.rooms.get(code)!.host.world.players.size).toBe(1);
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
    vi.stubEnv('VITE_SERVIDOR', `http://127.0.0.1:${portOf(games)}`);
    await buildClient(hosted);
    vi.unstubAllEnvs();

    const origin = `http://localhost:${portOf(site)}`;
    const page = await unwatched(await opened.tabs.newPage());
    const failed: string[] = [];
    page.on('response', (r) => r.status() < 400 || r.url().endsWith('/ws') || failed.push(r.url()));
    await page.goto(`${origin}${folder}/`);
    await loaded(page);
    await page.click('#create');
    const error = (): Promise<string> => page.$eval('#error', (el) => el.textContent);
    await expect.poll(error).toContain('No se pudo conectar');
    expect(manager.rooms.size).toBe(0);

    allowedOrigins.add(origin);
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const [code] = manager.rooms.keys();
    expect(await page.$eval('#lobbyLink', (el) => el.textContent)).toContain(`${origin}${folder}/?sala=${code}`);
    await page.click('#go');
    await expect.poll(() => page.evaluate(() => window.__ce?.game?.latest?.tick ?? 0)).toBeGreaterThan(5);
    expect(failed).toEqual([]);
  });
});
