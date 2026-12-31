import { afterAll, beforeAll, describe, test } from 'vitest';
import { DAWN_LASTS, PASS_NEWS } from '../../packages/client/src/entities/pass.ts';
import { BEAST, Biome, EnemyKind, Leg, NIGHT_TICKS, Phase, STRETCHES } from '../../packages/shared/src/index.ts';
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
    // Ten times shorter: that is all that this test waits for.
    await live.page.evaluate((lasts) => {
      const wait = window.setTimeout.bind(window);
      window.setTimeout = ((run: () => void, ms = 0, ...args: []) =>
        wait(run, ms === lasts ? ms / 10 : ms, ...args)) as typeof window.setTimeout;
    }, DAWN_LASTS);
    const last = { stretch: STRETCHES - 1, leg: Leg.LastNight, distance: BEAST.journey };
    Object.assign(world, { ...last, night: true, clock: NIGHT_TICKS - 2 });
    await live.page.waitForFunction((won) => window.__ce!.game!.latest!.phase === won, {}, Phase.Won);
    const read = () =>
      live.page.evaluate(() => ({
        open: document.querySelector<HTMLDialogElement>('#lobby')!.open,
        says: document.querySelector('#banner')!.textContent,
      }));
    await expect.poll(read).toEqual({ open: false, says: `${PASS_NEWS.won[2]} ${PASS_NEWS.won[0]}` });
    await expect.poll(async () => (await read()).open).toBe(true);
    expect(await live.page.$eval('#lobbyText', (el) => el.textContent)).toContain('las tres etapas');
  });

  it.concurrent('is not written over the Rescoldo while it falls apart', async ({ expect, live }) => {
    const { world } = await live.play(0);
    await live.page.evaluate(() => {
      const banner = document.querySelector('#banner')!,
        seen = ((window as { said?: [string, number][] }).said = []) as [string, number][];
      new MutationObserver(() => void seen.push([banner.textContent, performance.now()])).observe(banner, {
        childList: true,
      });
      banner.textContent = 'What was being said';
    });
    const last = { stretch: STRETCHES - 1, leg: Leg.LastNight, distance: BEAST.journey, biome: Biome.Volcano };
    Object.assign(world, { ...last, night: true, clock: NIGHT_TICKS });
    world.killEnemy(world.spawnEnemy(EnemyKind.EmberColossus, 60, 0, true)!);
    const said = () => live.page.evaluate(() => (window as { said?: [string, number][] }).said!);
    const won = `${PASS_NEWS.won[2]} ${PASS_NEWS.won[0]}`;
    await expect.poll(async () => (await said()).at(-1)?.[0]).toBe(won);
    const [[quiet, from], [, to]] = (await said()).slice(-2);
    expect(quiet).toBe('');
    expect(to - from).toBeGreaterThan(1200);
  });
});
