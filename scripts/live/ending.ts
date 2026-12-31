import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { Building, Difficulty, EnemyKind, type World } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** The window that tells a journey when it ends: who sees it, how it is used and what is there without its code. */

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
    await use(live);
  },
});

const text = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent);
/** Something bites the heart for the last time. */
function lose(world: World): void {
  world.chronicle().today(world).built.push(Building.Granary);
  world.hurtBeast(9999, EnemyKind.Tick);
}
const told = (page: Page): Promise<unknown> => page.waitForSelector('#lobby.told[open]', { timeout: 10_000 });
const isWhole = (page: Page): Promise<boolean> =>
  page.$eval('#lobby', (el) => el.classList.contains('calm') && el.classList.contains('told'));

describe.concurrent('the end of a journey', { timeout: 60_000 }, () => {
  it('a key completes it without choosing anything, and the next one plays again', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const { world } = await live.play(1);
    lose(world);
    await told(page);
    // Whoever was still fighting has not asked for anything.
    await page.keyboard.press('Enter');
    expect(await isWhole(page)).toBe(false);
    await new Promise((done) => void setTimeout(done, 800));
    await page.keyboard.press('Enter');
    expect(await isWhole(page)).toBe(true);
    expect(await text(page, '#tale .story')).toContain('los parásitos');
    expect(await page.$$eval('#tale .who', (all) => all.length)).toBe(2);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('go');
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('leave');
    await page.keyboard.press('Escape');
    expect(await page.$('#lobby[open]')).not.toBeNull();
    // For the next one it can be made harder, here as well.
    await page.click('#difficulty label:last-child');
    await expect.poll(() => world.difficulty).toBe(Difficulty.Hard);
    await page.focus('#go');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#lobby:not([open])');
    expect(await page.$eval('#lobby', (el) => el.className)).not.toContain('told');
    expect(await text(page, '#tale')).toBe('');
  });

  it('whoever reloads reads the same', async ({ expect, live }) => {
    await live.open();
    const { page } = live;
    const { world } = await live.play(0);
    lose(world);
    await told(page);
    const first = await text(page, '#tale');
    await page.reload();
    await loaded(page);
    await told(page);
    expect(await text(page, '#tale')).toBe(first);
  });

  it('for whoever asks for calm it is whole from the start, and no key is lost', async ({ expect, live }) => {
    await live.open((page) => page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]));
    const { page } = live;
    const { world } = await live.play(0);
    lose(world);
    await told(page);
    expect(await isWhole(page)).toBe(true);
    await page.keyboard.press('Enter');
    await page.waitForSelector('#lobby:not([open])');
  });

  it('without its code it still says how it ended, and lets go on', async ({ expect, live }) => {
    const errors: unknown[] = [];
    live.meet((path, answer, give) => {
      if (/\/end-[^/]*\.js$/.test(path)) answer.writeHead(404).end();
      else give();
    });
    await live.open(async (page) => void page.on('pageerror', (error) => errors.push(error)));
    const { page } = live;
    const { world } = await live.play(0);
    lose(world);
    await page.waitForSelector('#lobby[open]');
    expect(await page.$eval('#lobbyTitle', (el) => el.checkVisibility())).toBe(true);
    expect(await text(page, '#lobbyTitle')).toBe('La bestia cayó');
    await page.click('#go');
    await page.waitForSelector('#lobby:not([open])');
    expect(errors).toEqual([]);
  });
});
