import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { CROPS, EnemyKind, MOUTH, PLOTS, SAP, Shot, Stage } from '../../packages/shared/src/index.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, loaded } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** A game with the fingers and nothing else. They are not real ones: see wiki/environment/never-tested.md. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const onPhone = (page: Page, width = 844, height = 390): Promise<void> =>
  page.setViewport({ width, height, hasTouch: true, isMobile: true });

const it = test.extend<{ live: Live }>({
  live: async ({ onTestFinished }, use) => {
    const live = new Live(opened.browser, dist);
    onTestFinished(() => live.close());
    await live.open((page) => onPhone(page));
    await use(live);
  },
});

/** The middle of what there is there, in px. */
const middle = (page: Page, sel: string): Promise<[number, number]> =>
  page.$eval(sel, (el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return [left + width / 2, top + height / 2] as [number, number];
  });
const touch = async (page: Page, sel: string) => page.touchscreen.touchStart(...(await middle(page, sel)));
async function tap(page: Page, sel: string): Promise<void> {
  await (await touch(page, sel)).end();
}

/** All of it with taps: a mouse that moves takes the buttons away. */
async function begin(page: Page, way: '#create' | '#solo'): Promise<void> {
  await page.waitForSelector('body.touch');
  await page.tap(way);
  await page.waitForSelector('#lobby[open]');
  await page.tap('#go');
  await page.waitForSelector('#lobby:not([open])');
  await page.waitForSelector('#touch');
}
async function play({ page, manager }: Live) {
  await begin(page, '#create');
  const { world } = manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!.host;
  return { world, me: world.players.get(0)! };
}

describe.concurrent('with the fingers', { timeout: 60_000 }, () => {
  it('three fingers at once: one walks, another shoots and the third changes the crop', async ({ expect, live }) => {
    const { page } = live,
      { world, me } = await play(live);
    const from = me.mover.x;
    const walks = await page.touchscreen.touchStart(150, 250);
    await walks.move(210, 250);
    await expect.poll(() => me.mover.x).toBeGreaterThan(from + 5);
    const [x, y] = await middle(page, '[data-zone=fire]');
    const shoots = await page.touchscreen.touchStart(x, y);
    await shoots.move(x, y - 60);
    await expect.poll(() => [...world.projectiles.values()].some((one) => one.vy < 0)).toBe(true);
    const before = me.crop;
    await tap(page, '.slot:nth-child(2)');
    await expect.poll(() => me.crop).not.toBe(before);
    // The other two go on with what they were doing.
    const there = me.mover.x;
    await expect.poll(() => me.mover.x).toBeGreaterThan(there + 5);
    expect(await page.$$eval('.round.held', (all) => all.map((el) => (el as HTMLElement).dataset.zone))).toEqual([
      'fire',
    ]);
    await walks.end();
    await shoots.end();
  });

  it('what is in the hand of the farmer is done where they are, and the button says it', async ({ expect, live }) => {
    const { page } = live,
      { world, me } = await play(live);
    const word = () => page.$eval('[data-zone=interact]', (el) => [el.textContent, el.classList.contains('off')]);
    await expect.poll(word).toEqual(['', true]);
    Object.assign(me.mover, { x: PLOTS[1].x, y: PLOTS[1].y + 12 });
    await expect.poll(word).toEqual(['Plantar', false]);
    await tap(page, '[data-zone=interact]');
    await expect.poll(() => world.plots[1].stage).not.toBe(Stage.Empty);
    await expect.poll(word).toEqual(['Regar', false]);
  });

  it('over the crops there is one line at a time, and first what can be done there', async ({ expect, live }) => {
    const { page } = live,
      { world, me } = await play(live);
    const seen = () =>
      page.$$eval('#hint, #store', (all) =>
        all.filter((el) => el.checkVisibility() && el.getBoundingClientRect().height > 4).map(({ id }) => id),
      );
    world.stock = [world.shell().barn, 0, 0, 0];
    world.pickups.push({ id: 9999, crop: 0, x: 0, y: -60, lives: [900, 900, 900], stays: false });
    await expect.poll(seen).toEqual(['store']);
    Object.assign(me.mover, { x: MOUTH.x - 20, y: MOUTH.y });
    world.food = 40;
    await expect.poll(seen).toEqual(['hint']);
  });

  it('the bomb goes out when the finger leaves, and not if it has come back', async ({ expect, live }) => {
    const { page } = live,
      { world, me } = await play(live);
    const thrown = () => [...world.projectiles.values()].filter(({ kind }) => kind === Shot.Bomb).length;
    const bomb = world.seeds.findIndex((crop) => CROPS[crop].reach.lands);
    world.stock[world.seeds[bomb]] = 2;
    await tap(page, `.slot:nth-child(${bomb + 1})`);
    await expect.poll(() => me.crop).toBe(world.seeds[bomb]);
    const [x, y] = await middle(page, '[data-zone=use]');
    for (const [back, left] of [
      [true, 2],
      [false, 1],
    ] as const) {
      const finger = await page.touchscreen.touchStart(x, y);
      await finger.move(x - 50, y - 20);
      const { tick } = world;
      await expect.poll(() => world.tick).toBeGreaterThan(tick + 6);
      expect(thrown()).toBe(0);
      if (back) await finger.move(x, y);
      await finger.end();
      await expect.poll(() => world.tick).toBeGreaterThan(tick + 20);
      expect(world.stock[world.seeds[bomb]]).toBe(left);
    }
  });

  it('a call in the middle lets go of everything', async ({ expect, live }) => {
    const { page } = live,
      { world, me } = await play(live);
    const held = () => page.$$eval('.round.held, .stick.on', (all) => all.length);
    const phone = await page.createCDPSession(),
      [x, y] = await middle(page, '[data-zone=fire]');
    const fingers = (
      type: 'touchStart' | 'touchMove' | 'touchCancel',
      touchPoints: { x: number; y: number; id: number }[],
    ) => phone.send('Input.dispatchTouchEvent', { type, touchPoints });
    const fire = { x, y, id: 1 };
    await fingers('touchStart', [{ x: 150, y: 250, id: 0 }, fire]);
    await fingers('touchMove', [{ x: 210, y: 250, id: 0 }, fire]);
    await expect.poll(held).toBe(2);
    await fingers('touchCancel', []);
    await expect.poll(held).toBe(0);
    const { tick } = world;
    await expect.poll(() => world.tick).toBeGreaterThan(tick + 10);
    const there = me.mover.x;
    await expect.poll(() => world.tick).toBeGreaterThan(tick + 20);
    expect(me.mover.x).toBe(there);
  });

  it('with a thumb on the ground the pause and the cards can still be touched', async ({ expect, live }) => {
    // The cards do not move while they come out.
    await live.calm();
    const { page } = live,
      { world, me } = await play(live);
    const corn = () => page.$eval('.slot', (el) => el.getBoundingClientRect().left);
    // Before there is anything to choose, its box is already there, and the crops do not move when there is.
    const before = await corn(),
      gap = before - (await page.$eval('.pick.off', (el) => el.getBoundingClientRect().right));
    expect(gap).toBeGreaterThan(0);
    expect(gap).toBeLessThan(20);
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    await page.waitForSelector('.pick.waits');
    // To half a pixel: where the browser rounds is not a move.
    expect(await corn()).toBeCloseTo(before, 0);
    expect(await page.$eval('#sapText', (el) => el.textContent)).toBe('Elige una mejora');
    const walks = await page.touchscreen.touchStart(150, 250);
    await tap(page, '.pick');
    await page.waitForSelector('#cards:not([hidden]) button');
    await tap(page, '#cards button');
    await expect.poll(() => me.upgrades.length).toBe(1);
    await tap(page, '.round[data-key]');
    await page.waitForSelector('#pause[open]');
    await walks.end();
    await tap(page, '#pause form button');
    await page.waitForSelector('#pause:not([open])');
  });

  it('upright it asks to be turned, and whoever plays alone loses nothing meanwhile', async ({ expect, live }) => {
    const { page } = live;
    await begin(page, '#solo');
    await expect.poll(live.tick).toBeGreaterThan(5);
    await onPhone(page, 390, 844);
    await page.waitForSelector('#turn:not(:empty)');
    const stopped = await live.tick();
    await new Promise((done) => setTimeout(done, 300));
    expect(await live.tick()).toBeLessThan(stopped + 3);
    await onPhone(page);
    await expect.poll(() => page.$eval('#turn', (el) => el.checkVisibility())).toBe(false);
    await expect.poll(live.tick).toBeGreaterThan(stopped + 5);
  });

  it('on a tablet with a keyboard, the buttons are there only for whoever touches', async ({ expect, live }) => {
    const { page } = live,
      { me } = await play(live);
    const seen = () => page.$eval('#touch', (el) => el.checkVisibility());
    expect(await seen()).toBe(true);
    const from = me.mover.x;
    await page.keyboard.down('KeyD');
    await expect.poll(() => me.mover.x).toBeGreaterThan(from + 5);
    await page.keyboard.up('KeyD');
    expect(await seen()).toBe(false);
    await page.touchscreen.tap(150, 250);
    await expect.poll(seen).toBe(true);
  });

  it('no button is small or over another thing, and playing moves nothing of the page', async ({ expect, live }) => {
    const { page } = live,
      { world } = await play(live);
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    await page.waitForSelector('#sap.waits');
    for (const [width, height] of [
      [844, 390],
      [667, 375],
    ]) {
      await onPhone(page, width, height);
      const { small, over, out } = await page.evaluate(() => {
        const all = [...document.querySelectorAll('.round, .slot, .pick, #beast, #alarm:not(:empty), #trip')].filter(
          (el) => el.checkVisibility(),
        );
        const boxes = all.map((el) => ({ name: el.id || el.className, box: el.getBoundingClientRect() }));
        return {
          small: boxes.filter(({ box }) => box.width < 44 || box.height < 44).map(({ name }) => name),
          out: boxes
            .filter(({ box }) => box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight)
            .map(({ name }) => name),
          over: boxes.flatMap(({ name, box: a }, i) =>
            boxes
              .slice(i + 1)
              .filter(({ box: b }) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
              .map((other) => `${name} / ${other.name}`),
          ),
        };
      });
      expect({ small, over, out }).toEqual({ small: [], over: [], out: [] });
    }
    // Two fingers that open, two quick touches and one that stays.
    const [a, b] = [await page.touchscreen.touchStart(300, 200), await page.touchscreen.touchStart(340, 200)];
    await a.move(150, 200);
    await b.move(500, 200);
    await a.end();
    await b.end();
    for (let i = 0; i < 2; i++) await page.touchscreen.tap(400, 200);
    const still = () => page.evaluate(() => [visualViewport!.scale, scrollX, scrollY, String(document.getSelection())]);
    expect(await still()).toEqual([1, 0, 0, '']);
  });

  it('whoever only has a mouse downloads nothing of it, until they touch a screen', async ({ expect, live }) => {
    const { page } = live;
    const asked: string[] = [];
    await page.setViewport({ width: 1280, height: 720 });
    page.on('request', (request) => asked.push(request.url()));
    await page.reload();
    await loaded(page);
    await page.mouse.click(5, 5);
    const ofTouch = () => asked.filter((url) => /\/touch-[^/]*\.js/.test(url)).length;
    expect(ofTouch()).toBe(0);
    await page.evaluate(() => dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch' })));
    await expect.poll(ofTouch).toBe(1);
  });
});
