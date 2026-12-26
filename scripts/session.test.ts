import { once } from 'node:events';
import { rmSync } from 'node:fs';
import { connect, createServer, type AddressInfo, type Server } from 'node:net';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Page } from 'puppeteer-core';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { createGameServer, type GameServer } from '../packages/server/src/http.ts';
import { RoomManager, startClock } from '../packages/server/src/rooms.ts';
import { encodeCommand, type ServerMessage, type World } from '../packages/shared/src/index.ts';
import { SOFTWARE_GPU, openBrowser, type OpenBrowser } from './ver/browser.ts';
import { buildClient } from './ver/run.ts';

/** Reloading and losing the network in a real browser, with the real clock: `pnpm ver` replaces both. */
const OUT = resolve(import.meta.dirname, '../.verify/session-test');
const dist = join(OUT, 'dist');
const SIZE = { width: 640, height: 360 };
/** Generous: software graphics on a busy machine draw few frames per second. What takes 3 s is measured in net.test.ts. */
const WAIT = { timeout: 10_000 };

let opened: OpenBrowser, page: Page;
let manager: RoomManager, server: GameServer, proxy: Server, stopClock: () => void;
let friends: WebSocket[] = [];
/** From then on, the connections open at that time deliver nothing, and nobody is told. */
let goMute: () => void;

const port = (s: { address(): AddressInfo | string | null }): number => (s.address() as AddressInfo).port;

beforeAll(async () => {
  await buildClient(dist);
  opened = await openBrowser({ browser: 'chrome', size: SIZE }, join(OUT, 'perfil'), SOFTWARE_GPU);
}, 60_000);
afterAll(async () => {
  await opened.close();
  rmSync(OUT, { recursive: true, force: true, maxRetries: 3 });
});

beforeEach(async () => {
  manager = new RoomManager();
  server = createGameServer(manager, dist);
  server.http.listen(0, '127.0.0.1');
  await once(server.http, 'listening');
  stopClock = startClock(() => manager.step());
  let mutes: (() => void)[] = [];
  proxy = createServer((near) => {
    const far = connect(port(server.http), '127.0.0.1');
    let mute = false;
    mutes.push(() => (mute = true));
    near.on('data', (d) => mute || far.write(d));
    far.on('data', (d) => mute || near.write(d));
    near.on('close', () => mute || far.destroy());
    far.on('close', () => mute || near.destroy());
    for (const s of [near, far]) s.on('error', () => {});
  }).listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  goMute = () => {
    for (const silence of mutes) silence();
    mutes = [];
  };
  page = await opened.browser.newPage();
  await page.goto(`http://127.0.0.1:${port(proxy)}`);
  await page.waitForFunction(() => !!window.__ce);
});
afterEach(async () => {
  await page.close();
  for (const f of friends) f.close();
  friends = [];
  stopClock();
  for (const ws of server.wss.clients) ws.terminate();
  server.http.close();
  server.http.closeAllConnections();
  proxy.close();
});

/** Joins without a browser and returns the first answer. */
async function joinRoom(code: string): Promise<ServerMessage> {
  const ws = new WebSocket(`ws://127.0.0.1:${port(server.http)}/ws`);
  ws.binaryType = 'arraybuffer';
  friends.push(ws);
  await once(ws, 'open');
  const answer = once(ws, 'message') as Promise<[MessageEvent<string>]>;
  ws.send(encodeCommand({ t: 'join', name: 'Bea', code }));
  return JSON.parse((await answer)[0].data) as ServerMessage;
}
const tick = (): Promise<number> => page.evaluate(() => window.__ce?.game?.latest?.tick ?? -1);
/** What the player can read about the connection, if it is really on the screen. */
const notice = (): Promise<string> =>
  page.evaluate(() => {
    const el = document.querySelector('#notice');
    return el?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) ? el.textContent : '';
  });

/** The page creates a room and starts the game, with as many others as asked. */
async function play(others: number): Promise<{ code: string; world: World }> {
  await page.click('#create');
  await page.waitForSelector('#lobby[open]');
  const code = new URL(page.url()).searchParams.get('sala')!;
  for (let i = 0; i < others; i++) expect((await joinRoom(code)).t).toBe('welcome');
  await page.click('#go');
  await page.waitForSelector('#lobby:not([open])');
  return { code, world: manager.rooms.get(code)!.host.world };
}

it('reloading in a full room gives the seat back, in the same place', { timeout: 60_000 }, async () => {
  const { code, world } = await play(3);
  await page.keyboard.down('d');
  await expect.poll(() => world.players.get(0)!.mover.x, WAIT).toBeGreaterThan(60);
  await page.keyboard.up('d');
  await expect.poll(() => world.players.get(0)!.moving, WAIT).toBe(false);
  const { x } = world.players.get(0)!.mover;

  await page.goto('about:blank');
  await expect.poll(() => world.players.get(0)!.absent, WAIT).toBe(true);
  expect(await joinRoom(code)).toEqual({ t: 'error', reason: 'full' });
  // The browser brings back the page it had frozen, not a new one.
  await page.goBack();
  await expect.poll(() => world.players.get(0)!.absent, WAIT).toBe(false);

  await page.reload();
  await expect.poll(tick, WAIT).toBeGreaterThan(0);
  expect(world.players.get(0)!.mover.x).toBe(x);
  expect([...world.players.values()].map((p) => p.absent)).toEqual([false, false, false, false]);
  // And it answers to the player again.
  await page.keyboard.down('a');
  await expect.poll(() => world.players.get(0)!.mover.x, WAIT).toBeLessThan(x - 10);
  await page.keyboard.up('a');
});

it('on a mute network the game says so after 3 s and goes on by itself', { timeout: 60_000 }, async () => {
  const { world } = await play(1);
  await expect.poll(tick, WAIT).toBeGreaterThan(0);
  goMute();
  const start = performance.now();
  await expect.poll(notice, WAIT).toBe('Reconectando…');
  expect(performance.now() - start).toBeGreaterThan(2500);
  const { tick: before } = world;
  await expect.poll(tick, WAIT).toBeGreaterThan(before);
  expect(await notice()).toBe('');
  expect(world.players.size).toBe(2);
});

it('the notice that the game is over stays, whatever else has something to say', { timeout: 60_000 }, async () => {
  const { world } = await play(0);
  world.stock[0] = 1;
  await expect.poll(() => page.evaluate(() => window.__ce?.game?.latest?.stock[0]), WAIT).toBe(1);
  manager.shutdown();
  await expect.poll(notice, WAIT).toContain('Recarga');
  const text = await notice();
  await page.mouse.click(200, 200, { button: 'right' });
  await page.keyboard.press('KeyM');
  // Longer than any other message lasts.
  await sleep(3000);
  expect(await notice()).toBe(text);
});

it('alone and with the tab hidden, the game waits, still connected, and goes on', { timeout: 60_000 }, async () => {
  const { world } = await play(0);
  await expect.poll(() => world.tick, WAIT).toBeGreaterThan(10);
  const other = await opened.browser.newPage();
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
  await expect.poll(tick, WAIT).toBeGreaterThan(stopped);
});

it('whoever waits alone in a room can reload without losing it', { timeout: 60_000 }, async () => {
  await page.click('#create');
  await page.waitForSelector('#lobby[open]');
  const url = page.url();
  await page.reload();
  await page.waitForSelector('#lobby[open]');
  expect(page.url()).toBe(url);
  expect(manager.rooms.size).toBe(1);
});

it('leaving frees the seat at once and shows the menu', { timeout: 60_000 }, async () => {
  await page.click('#create');
  await page.waitForSelector('#lobby[open]');
  const code = new URL(page.url()).searchParams.get('sala')!;
  await joinRoom(code);
  await page.click('#leave');
  await expect.poll(() => manager.rooms.get(code)!.host.world.players.size, WAIT).toBe(1);
  await page.waitForFunction(() => !!window.__ce && !document.querySelector('#menu')!.hasAttribute('hidden'));
  expect(new URL(page.url()).search).toBe('');
});
