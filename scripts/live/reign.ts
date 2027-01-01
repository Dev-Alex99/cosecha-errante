import { afterAll, beforeAll, describe, test } from 'vitest';
import type { Hud } from '../../packages/client/src/hud.ts';
import {
  ARENA_RX,
  ARENA_RY,
  BEAST,
  EnemyKind,
  LAST_NIGHT,
  LAST_REIGN,
  Leg,
  PLAYER,
  Phase,
  SAP,
  type World,
} from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { LONGEST_OFFER, OF_A_BOSS, findCollisions } from '../ver/filled.ts';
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
    async ([, hasTouch, windows], { expect, live, onTestFinished }) => {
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
      // The one with the longest name.
      world.spawnEnemy(EnemyKind.LastQueen, 0, -60, true);
      await page.waitForSelector('#bane.on', { timeout: 20_000 });
      // Whoever lies on the ground is told something else, and not the tip.
      const stands = setInterval(() => void (world.players.get(0)!.hp = PLAYER.hp), 20);
      onTestFinished(() => clearInterval(stands));
      const wrong: string[] = [];
      for (const [width, height] of windows) {
        await see([width, height]);
        // Another one each time, far from the heart: until it gets there, the alarm does not stop.
        world.enemies = world.enemies.filter(({ kind }) => kind !== EnemyKind.Corn);
        world.spawnEnemy(EnemyKind.Corn, -270, 0, true)!.state = 'loose';
        world.beastHp = BEAST.hp;
        await page.waitForSelector('#alarm:not(:empty)');
        await page.evaluate(
          ({ x, y, tip }) => {
            const { hud } = window.__ce!.game as unknown as { hud: Hud };
            hud.says.begin();
            // Who it is, as when it has just changed.
            Object.assign(hud['reign']!, { named: performance.now() + 9000 });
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
            ...(document.querySelector('#bane.on') ? ['bane', ...named('#bane.named > p', 'name')] : []),
          ];
        });
        expect(more.filter((id) => id.startsWith('front'))).toHaveLength(4);
        expect(more).toContain('alarm');
        // All of its name, in one line.
        const lines = await page.$eval(
          '#bane > p',
          (el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).fontSize),
        );
        if (width > height) expect(lines).toBeLessThan(1.5);
        expect([more.includes('bane'), more.includes('name0')]).toEqual([width > height, width > height]);
        const over = await page.evaluate(findCollisions, ['beast', 'trip', 'slots', 'banner', ...more]);
        // Its name is part of it.
        wrong.push(...over.filter((what) => what !== 'bane over name0').map((what) => `${width}x${height} ${what}`));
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

  /** As a boss comes, with nobody else there. */
  async function fights(live: Live, others: number, kind: EnemyKind = EnemyKind.LastQueen): Promise<World> {
    const { world } = await live.play(others);
    await live.page.waitForSelector('#banner.show');
    Object.assign(world, { leg: Leg.LastNight, night: true, clock: 0, distance: BEAST.journey, beastHp: BEAST.hp });
    world.enemies = [];
    world.spawnEnemy(kind, 0, -60, true);
    return world;
  }

  it.for([
    [1, false],
    [4, false],
    [1, true],
    [4, true],
  ] as const)(
    'with the cards open, what there is to read covers none of them: %i, by touch %s',
    async ([players, hasTouch], { expect, live }) => {
      const { page } = live;
      const windows = [
        [1280, 720],
        [844, 390],
        [667, 375],
        [640, 360],
      ] as const;
      const see = ([width, height]: readonly [number, number]): Promise<void> =>
        page.setViewport({ width, height, hasTouch, isMobile: hasTouch });
      await see(windows[0]);
      await page.waitForSelector('#create');
      const world = await fights(live, players - 1);
      for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100, true)!);
      // Those that take the most room.
      world.players.get(0)!.offer = [...LONGEST_OFFER];
      if (hasTouch) {
        await page.touchscreen.tap(30, 150);
        await page.waitForSelector('body.touch #touch');
      }
      await page.waitForSelector('#bane.on', { timeout: 20_000 });
      await page.waitForSelector('#sap.waits');
      const wrong: string[] = [];
      let hidden = 0;
      for (const size of windows) {
        await see(size);
        if (hasTouch) await page.tap('#sap');
        else await page.keyboard.press('KeyQ');
        await page.waitForSelector('#cards:not([hidden])');
        world.beastHp = BEAST.hp;
        await page.evaluate((tip) => {
          const { hud } = window.__ce!.game as unknown as { hud: Hud };
          hud.says.begin();
          hud.banner(tip, 9);
        }, OF_A_BOSS.tip);
        await new Promise((resolve) => setTimeout(resolve, 600));
        const isRead = await page.$eval('#banner', (el) => el.checkVisibility({ visibilityProperty: true }));
        if (!isRead) hidden++;
        const over = await page.evaluate(findCollisions, [
          'cards',
          'beast',
          'trip',
          'bane',
          ...(isRead ? ['banner'] : []),
        ]);
        // How the cards and the corners share the rest of the screen is the same without a boss: see screen.ts.
        const ofHers = over.filter((what) => /bane|banner/.test(what));
        wrong.push(...ofHers.map((what) => `${size.join('x')} ${what}`));
        if (hasTouch) await page.tap('#sap');
        else await page.keyboard.press('KeyQ');
        await page.waitForSelector('#cards[hidden]');
      }
      expect(wrong).toEqual([]);
      // By touch the cards take the place of what is read.
      expect(hidden).toBe(hasTouch ? windows.length : 0);
    },
  );

  it('the screen goes up until its head is under its life, and its life is seen through over whoever plays', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await page.setViewport({ width: 1280, height: 720 });
    const world = await fights(live, 0, EnemyKind.EmberColossus);
    const [boss] = world.enemies,
      me = world.players.get(0)!;
    let at = { x: 0, y: -85 },
      stands = { x: 0, y: 0 };
    const stays = setInterval(() => {
      world.enemies = [boss];
      Object.assign(boss, at);
      Object.assign(me.mover, stands);
      me.hp = PLAYER.hp;
      world.beastHp = BEAST.hp;
    }, 20);
    try {
      await page.waitForSelector('#bane.on', { timeout: 20_000 });
      const top = (): Promise<number> =>
        page.evaluate(() => (window.__ce!.view as unknown as { sight: { y: number } }).sight.y);
      const isVeiled = (): Promise<boolean> => page.$eval('#bane', (el) => el.classList.contains('veiled'));
      // Farther down it needs no room.
      at = { x: 0, y: 60 };
      await new Promise((resolve) => setTimeout(resolve, 2500));
      const before = await top();
      at = { x: 0, y: -85 };
      await expect.poll(top, { timeout: 10_000 }).toBeLessThan(before - 15);
      await expect.poll(isVeiled, { timeout: 10_000 }).toBe(false);
      // In a low window the root takes more of the world.
      await page.setViewport({ width: 640, height: 360 });
      at = { x: 200, y: 60 };
      stands = { x: 0, y: -ARENA_RY + 12 };
      await expect.poll(isVeiled, { timeout: 10_000 }).toBe(true);
      // What it is about to get back does not blink for whoever asks for calm. A page that nobody looks at stops all of them.
      await page.evaluate(() => {
        const isStill = ({ cssRules: [rule] }: CSSStyleSheet): boolean => rule.cssText.startsWith('*');
        document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => !isStill(sheet));
      });
      const moves = (): Promise<string> => page.$eval('#bane q', (el) => getComputedStyle(el).animationName);
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
      expect(await moves()).toBe('call');
      await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
      expect(await moves()).toBe('none');
    } finally {
      clearInterval(stays);
    }
  });

  it('from when she comes until the journey is won, her life goes down, flowers and leaves nothing over the end', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    await page.setViewport({ width: 1280, height: 720 });
    const { world } = await live.play(0);
    await page.waitForSelector('#banner.show');
    Object.assign(world, {
      leg: Leg.Return,
      stretch: 2,
      night: true,
      clock: LAST_NIGHT.returns + 1,
      distance: BEAST.journey,
    });
    world.enemies = [];
    const queen = world.spawnEnemy(EnemyKind.LastQueen, 0, -60, true)!;
    // What she eats meanwhile does not count.
    let most = queen.maxHp;
    const keeps = setInterval(() => {
      if (world.phase !== Phase.Playing) return;
      queen.hp = Math.min(queen.hp, most);
      world.beastHp = BEAST.hp;
      world.enemies = world.enemies.filter((one) => one === queen);
    }, 20);
    try {
      await page.waitForSelector('#bane.on', { timeout: 20_000 });
      const read = () =>
        page.evaluate(() => {
          const box = document.querySelector('#bane')!;
          return {
            life: Number(box.getAttribute('aria-valuenow')),
            knots: [...box.querySelectorAll('b')].filter((one) => one.classList.contains('open')).length,
            flowers: box.querySelectorAll('em').length,
          };
        });
      const seen: number[] = [];
      for (const part of [
        0.9,
        ...LAST_REIGN.steps.map(([at]) => at - 0.02).filter((at) => at < 0.9 && at > 0.05),
        0.02,
      ]) {
        most = queen.maxHp * part;
        await expect.poll(async () => (await read()).life).toBeLessThanOrEqual(Math.ceil(part * 100) + 1);
        seen.push((await read()).knots);
      }
      expect([seen[0], seen.at(-1)]).toEqual([0, 2]);
      expect(seen).toEqual(seen.toSorted((a, b) => a - b));
      world.killEnemy(queen);
      await expect.poll(async () => (await read()).flowers).toBe(5);
      expect((await read()).life).toBe(0);
      await expect.poll(() => world.phase, { timeout: 20_000 }).toBe(Phase.Won);
      await page.waitForSelector('#bane:not(.on)');
      await page.waitForSelector('#lobby[open]', { timeout: 30_000 });
      expect(await page.$$eval('#bane > div, .front', (all) => all.length)).toBe(0);
    } finally {
      clearInterval(keeps);
    }
  });
});
