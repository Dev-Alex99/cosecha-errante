import { afterAll, beforeAll, describe, test } from 'vitest';
import { DAWN_LASTS, WON_NEWS } from '../../packages/client/src/entities/pass.ts';
import { BEAST, EnemyKind, Leg, NIGHT_TICKS, Phase, STRETCHES } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** How a game ends, with the real server. */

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

describe('the last dawn', () => {
  it.concurrent('is seen before the window with the results covers it', async ({ expect, live }) => {
    const { world } = await live.play(0);
    // Until the camera arrives nothing is said, and nobody gets to the last dawn that soon.
    await live.page.waitForSelector('#banner.show');
    // Shorter: that is all that this test waits for. What was being said still has to go before.
    await live.page.evaluate((lasts) => {
      const wait = window.setTimeout.bind(window);
      window.setTimeout = ((run: () => void, ms = 0, ...args: []) =>
        wait(run, ms === lasts ? ms / 4 : ms, ...args)) as typeof window.setTimeout;
    }, DAWN_LASTS);
    const last = { stretch: STRETCHES - 1, leg: Leg.Return, distance: BEAST.journey };
    Object.assign(world, { ...last, night: true, clock: NIGHT_TICKS - 2 });
    await live.page.waitForFunction((won) => window.__ce!.game!.latest!.phase === won, {}, Phase.Won);
    const read = () =>
      live.page.evaluate(() => ({
        open: document.querySelector<HTMLDialogElement>('#lobby')!.open,
        says: document.querySelector('#banner')!.textContent,
      }));
    await expect.poll(read).toEqual({ open: false, says: `${WON_NEWS[2]} ${WON_NEWS[0]}` });
    await expect.poll(async () => (await read()).open).toBe(true);
    expect(await live.page.$eval('#lobbyText', (el) => el.textContent)).toContain('las tres etapas');
  });

  it.concurrent('is not written over the Queen while the light comes out of her', async ({ expect, live }) => {
    const { world } = await live.play(0);
    await live.page.waitForSelector('#banner.show');
    await live.page.evaluate(() => {
      const banner = document.querySelector('#banner')!,
        seen = ((window as { said?: [string, number][] }).said = []) as [string, number][];
      new MutationObserver(() => {
        const says = banner.classList.contains('show') ? banner.textContent : '';
        if (says !== seen.at(-1)?.[0]) seen.push([says, performance.now()]);
      }).observe(banner, { attributes: true, childList: true });
    });
    const last = { stretch: STRETCHES - 1, leg: Leg.Return, distance: BEAST.journey };
    Object.assign(world, { ...last, night: true, clock: NIGHT_TICKS });
    world.killEnemy(world.spawnEnemy(EnemyKind.LastQueen, 60, 0, true)!);
    const said = () => live.page.evaluate(() => (window as { said?: [string, number][] }).said!);
    const won = `${WON_NEWS[2]} ${WON_NEWS[0]}`;
    await expect.poll(async () => (await said()).at(-1)?.[0]).toBe(won);
    const [[quiet, from], [, to]] = (await said()).slice(-2);
    expect(quiet).toBe('');
    expect(to - from).toBeGreaterThan(1200);
  });
});
