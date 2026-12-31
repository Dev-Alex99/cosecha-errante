import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { gameScale, menuScale } from '../../packages/client/src/render/framing.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The room, on what grows out of the beast: who is in it, in any window, and what is left of it when the game starts.

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const it = test.extend<{ live: Live }>({
  live: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open();
    await use(live);
  },
});

const readRoom = () => {
  const box = document.querySelector<HTMLDialogElement>('#lobby')!;
  return {
    open: box.open,
    grown: box.classList.contains('grown') && box.classList.contains('carved'),
    seats: [...box.querySelectorAll('#seats li')].map((one) => one.textContent),
    flowers: box.querySelectorAll('#lobbySeats canvas').length,
    grows: box.querySelector('canvas') !== null,
    hud: document.querySelector('#hud')!.checkVisibility({ visibilityProperty: true }),
  };
};
/** How far its flower is from the middle of each name, and how much there is to scroll. */
const measureRoom = () => {
  const box = document.querySelector('#lobby')!,
    flowers = [...box.querySelectorAll('#lobbySeats canvas')];
  const middle = (el: Element): number => {
    const { left, width } = el.getBoundingClientRect();
    return left + width / 2;
  };
  return {
    far: Math.max(...[...box.querySelectorAll('#seats li')].map((li, i) => Math.abs(middle(li) - middle(flowers[i])))),
    scrolls: [box.scrollHeight - box.clientHeight, box.scrollWidth - box.clientWidth],
    behind: document.elementFromPoint(innerWidth - 5, 5) === box,
  };
};
const scaleOf = (page: Page) => page.evaluate(() => (window.__ce!.view as unknown as { scale: number }).scale);

describe.concurrent('the room', { timeout: 60_000 }, () => {
  it('shows who is in each seat, in any window, and it is gone when the game starts', async ({ expect, live }) => {
    const { page, manager } = live;
    await page.setViewport({ width: 1280, height: 720 });
    await page.type('#name', 'Ana María');
    await page.click('#create');
    await page.waitForSelector('#lobby[open]');
    const free = 'libre';
    const waiting = { open: true, grown: true, flowers: 4, grows: true, hud: false };
    const room = () => page.evaluate(readRoom);
    await expect.poll(room).toEqual({ ...waiting, seats: ['Ana María (tú)', free, free, free] });
    // The whole beast is behind it, as in the menu.
    await expect.poll(() => scaleOf(page)).toBeCloseTo(menuScale(1280, 720));
    const code = new URL(page.url()).searchParams.get('sala')!;
    for (let i = 0; i < 3; i++) await live.joinRoom(code);
    await expect.poll(room).toEqual({ ...waiting, seats: ['Ana María (tú)', 'Bea', 'Bea', 'Bea'] });
    for (const [width, height] of [
      [640, 360],
      [390, 844],
      [844, 390],
      [960, 540],
      [1920, 1080],
      [1280, 720],
    ]) {
      await page.setViewport({ width, height });
      const now = () => page.evaluate(measureRoom);
      await expect.poll(async () => (await now()).far, { message: `${width}x${height}` }).toBeLessThan(4);
      expect(await now(), `${width}x${height}`).toMatchObject({ scrolls: [0, 0], behind: true });
    }
    // Its flower closes, and there is a bud again.
    live.leaveLast();
    await expect.poll(room).toEqual({ ...waiting, seats: ['Ana María (tú)', 'Bea', 'Bea', free] });
    await page.click('#go');
    await expect.poll(room).toMatchObject({ open: false, grown: false, grows: false, hud: true });
    await expect.poll(() => scaleOf(page)).toBeCloseTo(gameScale(1280, 720, 1));
    // How it ended is told in a window, over the game.
    manager.rooms.get(code)!.host.world.hurtBeast(9999);
    await expect.poll(room).toMatchObject({ open: true, grown: false, grows: false, seats: [], hud: true });
  });

  it('the link and the code are copied with a click, and marked if the browser does not let it', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await page.click('#create');
    await page.waitForSelector('#lobby.shared');
    const url = page.url(),
      code = new URL(url).searchParams.get('sala');
    await page.evaluate(() => {
      const copied: string[] = [];
      Object.assign(window, { copied });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text: string) => void copied.push(text) },
      });
    });
    const says = (id: string) => page.$eval(id, (el) => el.textContent);
    await page.click('#copyLink');
    await expect.poll(() => says('#copyLink')).toBe('Copiado');
    await page.click('#copyCode');
    await expect.poll(() => says('#copyCode')).toBe('Copiado');
    expect(await page.evaluate(() => (window as unknown as { copied: string[] }).copied)).toEqual([url, code]);
    await expect.poll(() => says('#copyLink')).toBe('Copiar enlace');
    // As over http, where there is none.
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
    await page.click('#copyLink');
    await expect.poll(() => says('#copyLink')).toBe('Cópialo a mano');
    expect(await page.evaluate(() => getSelection()!.toString())).toContain(url);
  });

  it('alone there are no seats, and its difficulty opens its flower', async ({ expect, live: { page } }) => {
    await page.click('#solo');
    await page.waitForSelector('#lobby[open]');
    const open = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLCanvasElement>('#lobbyRoots canvas')]
          .filter(({ width, height }) => width === height && width > 15)
          .map((el) =>
            el
              .getContext('2d')!
              .getImageData(0, 0, el.width, el.height)
              .data.some((value) => value > 0),
          ),
      );
    // The two difficulties, and what sets off.
    await expect.poll(open).toEqual([true, false, true]);
    await page.click('#difficulty label:last-child');
    await expect.poll(open).toEqual([false, true, true]);
    expect(await page.evaluate(readRoom)).toMatchObject({ seats: [], flowers: 0, grown: true });
    await page.focus('#difficulty :checked');
    await page.keyboard.press('ArrowUp');
    await expect.poll(open).toEqual([true, false, true]);
    await page.click('#go');
    await expect.poll(() => page.evaluate(readRoom)).toMatchObject({ open: false, grows: false, hud: true });
  });

  it('what could not be is whole on the screen, also in a low window full of villages', async ({
    expect,
    live: { page },
  }) => {
    await page.evaluate(() => {
      const known = ['ABCDEFGH', 'WMWMWMWM', 'K7PQ3RST'].map((code) => ({
        code,
        seat: 0,
        token: 'x',
        levels: 15,
        next: 3,
        at: Date.now(),
      }));
      localStorage.setItem('ce:villages', JSON.stringify(known));
    });
    await page.setViewport({ width: 640, height: 360 });
    await page.reload();
    await loaded(page);
    // As long as the longest of them.
    await page.type('#code', 'AB');
    await page.evaluate(() => {
      new MutationObserver(([{ target }], me) => {
        me.disconnect();
        (target as HTMLElement).textContent = 'El servidor no puede abrir ahora los pueblos guardados. '.repeat(3);
      }).observe(document.querySelector('#error')!, { childList: true });
    });
    await page.click('#join');
    const bottom = () => page.$eval('#error', (el) => [el.textContent.length > 100, el.getBoundingClientRect().bottom]);
    await expect.poll(async () => (await bottom())[0]).toBe(true);
    await page.click('#join');
    expect((await bottom())[1]).toBeLessThanOrEqual(360);
  });
});
