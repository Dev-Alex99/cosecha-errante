import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Hud } from '../../packages/client/src/hud.ts';
import { ARENA_RX, ARENA_RY, BEAST, EnemyKind, Leg } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { OF_A_BOSS, findCollisions } from '../ver/filled.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The life of a boss and what is said around it, in a real window.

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

describe.concurrent('the life of a boss', { timeout: 60_000 }, () => {
  it.for([
    [
      'any window',
      false,
      [
        [1920, 1080],
        [1280, 720],
        [1024, 768],
        [844, 390],
        [820, 500],
        [640, 360],
        [390, 844],
      ],
    ],
    [
      'a phone, with the buttons for the fingers',
      true,
      [
        [844, 390],
        [667, 375],
      ],
    ],
  ] as const)(
    'its life, the alarm, what comes over each edge and what there is to read fit in %s',
    async ([, hasTouch, windows], { expect, live }) => {
      const { page } = live;
      const see = ([width, height]: readonly [number, number]): Promise<void> =>
        page.setViewport({ width, height, hasTouch, isMobile: hasTouch });
      await see(windows[0]);
      await page.waitForSelector('#create');
      const { world } = await live.play(0);
      await page.waitForSelector('#banner.show');
      if (hasTouch) {
        // The mouse that has pressed the buttons of the menu takes those away.
        await page.touchscreen.tap(30, 150);
        await page.waitForSelector('body.touch #touch');
      }
      // Nobody takes life from it, and it stays where the camera has to make room for it.
      Object.assign(world, { leg: Leg.LastNight, night: true, clock: 0, distance: BEAST.journey, beastHp: BEAST.hp });
      world.spawnEnemy(EnemyKind.EmberColossus, 0, -60, true);
      world.spawnEnemy(EnemyKind.Corn, 150, 0)!.state = 'loose';
      await page.waitForSelector('#bane.on', { timeout: 20_000 });
      const wrong: string[] = [];
      for (const [width, height] of windows) {
        await see([width, height]);
        await page.evaluate(
          ({ x, y, tip }) => {
            const { hud } = window.__ce!.game as unknown as { hud: Hud };
            hud.says.begin();
            hud.warn([
              { x, y: 0, side: 'right' },
              { x: -x, y: 0, side: 'left' },
              { x: 0, y: -y, side: 'up' },
              { x: 0, y, side: 'down' },
            ]);
            hud.banner(tip, 9);
          },
          { x: ARENA_RX, y: ARENA_RY, tip: OF_A_BOSS.tip },
        );
        // They look around now and then, and what there is to read goes up to its place.
        await new Promise((resolve) => setTimeout(resolve, 600));
        const more = await page.evaluate(() => {
          const named = (sel: string, name: string): string[] =>
            [...document.querySelectorAll(sel)]
              // What is only for whoever listens measures one.
              .filter((one) => one.getBoundingClientRect().width > 1)
              .map((one, i) => (one.id ||= `${name}${i}`));
          return [
            ...named('.front', 'front'),
            ...named('#touch .round', 'button'),
            ...named('#mine > *', 'mine'),
            ...(document.querySelector('#alarm')!.textContent ? ['alarm'] : []),
            // In a phone held upright there is no room between the corners.
            ...(document.querySelector('#bane.on') ? ['bane'] : []),
          ];
        });
        expect(more.filter((id) => id.startsWith('front'))).toHaveLength(4);
        expect(more.includes('bane')).toBe(width > height);
        const over = await page.evaluate(findCollisions, ['beast', 'trip', 'slots', 'banner', ...more]);
        wrong.push(...over.map((what) => `${width}x${height} ${what}`));
        const spare = await page.evaluate(() => {
          const banner = document.querySelector('#banner')!,
            said = document.createRange();
          said.selectNodeContents(banner);
          const sides = 2 * parseFloat(getComputedStyle(banner).paddingLeft);
          return banner.getBoundingClientRect().width - said.getBoundingClientRect().width - sides;
        });
        // Its leaf is as wide as what it says.
        if (spare > 3) wrong.push(`${width}x${height} a leaf with ${Math.round(spare)} to spare`);
      }
      expect(wrong).toEqual([]);
    },
  );
});
