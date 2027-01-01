import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import {
  Building,
  CROPS,
  EnemyKind,
  Feat,
  Grip,
  Guest,
  MOUTH,
  PLOTS,
  Phase,
  RUINS,
  SAP,
  Shot,
  Stage,
  Upgrade,
  type World,
} from '../../packages/shared/src/index.ts';
import { goesAs } from '../../packages/client/src/who-texts.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { tooSmall } from '../ver/fingertip.ts';
import { Live, loaded } from '../ver/live.ts';
import { overText, settled } from '../ver/over.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

/** A game with the fingers and nothing else. They are not real ones: see wiki/environment/never-tested.md. */

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

const PHONES = [
  [844, 390],
  [667, 375],
  [780, 300],
  [740, 320],
  [568, 320],
];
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
async function begin(
  page: Page,
  way: '#create' | '#solo',
  before: () => void | Promise<void> = () => {},
): Promise<void> {
  await page.waitForSelector('body.touch');
  await page.tap(way);
  await page.waitForSelector('#lobby[open]');
  await before();
  await page.tap('#go');
  await page.waitForSelector('#lobby:not([open])');
  await page.waitForSelector('#touch');
}
const worldOf = ({ page, manager }: Live): World =>
  manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!.host.world;
/** `before`: what is done to the world before setting off, and `brings`, what the room has then. */
async function play(live: Live, before?: (world: World) => void, brings?: string) {
  const { page } = live;
  await begin(page, '#create', async () => {
    before?.(worldOf(live));
    if (!brings) return;
    // Nobody else gets a village with the room already open, and it makes room for what can be chosen with it.
    await page.waitForSelector(`${brings}:not([hidden])`);
    await page.waitForFunction(() => document.querySelector('#go')!.getBoundingClientRect().bottom <= innerHeight);
  });
  const world = worldOf(live);
  return { world, me: world.players.get(0)! };
}

const FIRST = { level: 1, given: [], relic: false },
  INN = { ...RUINS, works: { [Building.Inn]: FIRST } },
  // With its hats, those that have been won and those that have not.
  WHOLE_INN = { ...RUINS, works: { [Building.Inn]: { ...FIRST, level: 2 } }, feats: [Feat.Queen, Feat.Journey] },
  WITH_SEEDS = { ...RUINS, works: { ...INN.works, [Building.Seedhouse]: FIRST } },
  WITH_BOTH = { ...WHOLE_INN, works: { ...WHOLE_INN.works, [Building.Seedhouse]: FIRST } };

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
    // As with its key, a touch that lasts goes on with what comes next: until the world has seen it end, it would water.
    await expect.poll(() => me.grip).toBe(Grip.Open);
    world.plots[1].stage = Stage.Dry;
    await expect.poll(word).toEqual(['Regar', false]);
    // With a barrow, one touch takes the whole bed. If it lasts, it may also have planted again where they are.
    me.upgrades = [Upgrade.Barrow];
    world.plots.slice(0, 3).forEach((plot) => Object.assign(plot, { stage: Stage.Ripe, t: 0 }));
    await expect.poll(word).toEqual(['Cosechar', false]);
    await tap(page, '[data-zone=interact]');
    await expect.poll(() => [0, 2].map((i) => world.plots[i].stage)).toEqual([Stage.Empty, Stage.Empty]);
    expect(world.chronicle().today(world).harvested).toBe(3);
  });

  it('whoever throws the food does it from afar with a touch each time, and not by leaving the finger', async ({
    expect,
    live,
  }) => {
    const { page } = live,
      { world, me } = await play(
        live,
        (lobby) => {
          lobby.setVillage(INN);
          lobby.setGuest(0, Guest.Muleteer);
        },
        '#going',
      );
    world.stock = [9, 9, 9, 9];
    world.food = 10;
    Object.assign(me.mover, { x: MOUTH.x - 50, y: MOUTH.y + 92 });
    await expect.poll(() => page.$eval('[data-zone=interact]', (el) => el.textContent)).toBe('Lanzar');
    const left = () => world.stock.reduce((sum, units) => sum + units, 0);
    const stays = await touch(page, '[data-zone=interact]');
    await expect.poll(left).toBe(35);
    // Longer than it takes to rest from one.
    const { tick } = world;
    await expect.poll(() => world.tick).toBeGreaterThan(tick + 30);
    expect(left()).toBe(35);
    await stays.end();
    await tap(page, '[data-zone=interact]');
    await expect.poll(left).toBe(34);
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
      // What is not thrown is known only after waiting for it.
      const then = world.tick;
      if (back) await expect.poll(() => world.tick).toBeGreaterThan(then + 20);
      await expect.poll(() => world.stock[world.seeds[bomb]]).toBe(left);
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
    await live.calm();
    const { page } = live;
    await begin(page, '#create', async () => {
      const code = new URL(page.url()).searchParams.get('sala')!;
      // The list of who plays is as long as it can be.
      for (const name of ['Ana', 'Sole', 'Bernardina']) await live.joinRoom(code, name);
    });
    const world = worldOf(live);
    for (let i = 0; i < SAP.opens[0]; i++) world.killEnemy(world.spawnEnemy(EnemyKind.Corn, 0, 100)!);
    await page.waitForSelector('.pick.waits');
    const wrong = () =>
      page.evaluate(() => {
        /** In hundredths of a pixel: what is 44 px high can measure 43.99999. */
        const boxOf = (el: Element) => {
          const { left, top, right, bottom, width, height } = el.getBoundingClientRect(),
            [l, t, r, b, w, h] = [left, top, right, bottom, width, height].map((size) => Number(size.toFixed(2)));
          return { left: l, top: t, right: r, bottom: b, width: w, height: h };
        };
        // The longest that there is to say.
        document.querySelector('#touch')!.classList.remove('plain');
        document.querySelector('#hint')!.textContent =
          'Dar cebolla: +10 de comida, riega, 20 s con menos hambre, la pone contenta';
        const seen = '#hint, .round, .slot, .pick, #beast, #alarm:not(:empty), #trip, #cards:not([hidden]) button';
        const all = [...document.querySelectorAll<HTMLElement>(seen)].filter((el) =>
          el.checkVisibility({ visibilityProperty: true }),
        );
        const boxes = all.map((el) => ({
          name: el.id || el.dataset.zone || el.className || el.textContent,
          box: boxOf(el),
        }));
        return {
          small: boxes
            .filter(({ name, box }) => name !== 'hint' && (box.width < 44 || box.height < 44))
            .map(({ name }) => name),
          out: [...boxes, { name: 'clock', box: boxOf(document.querySelector('#clock')!) }]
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
    const everywhere = async (): Promise<void> => {
      // The last one is upright, and wide enough for nobody to be asked to turn it.
      for (const [width, height] of [...PHONES, [600, 960]]) {
        await onPhone(page, width, height);
        await expect.poll(wrong, { message: `${width}x${height}` }).toEqual({ small: [], over: [], out: [] });
      }
    };
    await everywhere();
    await tap(page, '.pick');
    await page.waitForSelector('#cards:not([hidden]) button');
    await everywhere();
    await tap(page, '.pick');
    await page.waitForSelector('#cards[hidden]');
    await onPhone(page);
    // And the farmer is larger than with a mouse in a window of that size: see `gameScale`.
    await expect.poll(() => page.evaluate(() => (window.__ce!.view as unknown as { scale: number }).scale)).toBe(1.3);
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

  for (const [width, height] of [
    [844, 390],
    [667, 375],
  ] as const)
    it(`out of the game nothing is smaller than a fingertip either, in ${width}x${height}`, async ({
      expect,
      live,
    }) => {
      await live.calm();
      const { page } = live,
        small: Record<string, string[]> = {};
      await onPhone(page, width, height);
      await page.waitForSelector('body.touch');
      const look = async (name: string, box: string) => void (small[name] = await tooSmall(page, box));
      await look('menu', '#menu');
      expect(await page.$eval('#menu', (el) => el.scrollHeight - el.clientHeight)).toBe(0);
      for (const name of ['Story', 'Volume', 'Keys', 'Credits']) {
        await page.tap(`#open${name}`);
        const dialog = `#${name.toLowerCase()}[open]`;
        await page.waitForSelector(dialog);
        await look(name, dialog);
        await page.$eval(dialog, (el) => (el as HTMLDialogElement).close());
      }
      await page.tap('#create');
      await page.waitForSelector('#lobby.grown[open]');
      await look('room', '#lobby');
      const world = worldOf(live);
      world.setVillage(WHOLE_INN);
      await page.waitForSelector('#going:not([hidden])');
      await page.waitForSelector('#lobby.tight');
      await expect.poll(() => page.$eval('#lobby', (el) => el.scrollHeight - el.clientHeight)).toBe(0);
      await look('inn', '#lobby');
      await page.tap('#whoOpen');
      await page.waitForSelector('#who.grown[open]');
      await look('who', '#who');
      expect(await page.$eval('#who', (el) => el.scrollHeight - el.clientHeight)).toBe(0);
      await page.tap('#whoGuests label:nth-of-type(3)');
      await expect.poll(() => world.players.get(0)!.guest).toBe(Guest.Muleteer);
      await page.tap('#who button');
      await page.waitForSelector('#who:not([open])');
      await page.tap('#go');
      await page.waitForSelector('#touch');
      // While the camera comes down there is nothing to pause.
      await expect
        .poll(async () => {
          await tap(page, '.round[data-key]');
          return page.$eval('#pause', (el) => (el as HTMLDialogElement).open);
        })
        .toBe(true);
      await look('pause', '#pause');
      // None of those of the game looks as if it could be pressed.
      const seen = () =>
        page.$$eval(
          '.round, .pick',
          (all) => all.filter((el) => el.checkVisibility({ visibilityProperty: true })).length,
        );
      expect(await seen()).toBe(0);
      await page.$eval('#pause', (el) => (el as HTMLDialogElement).close());
      await expect.poll(seen).toBe(6);
      world.phase = Phase.Won;
      await page.waitForSelector('#lobby.ready');
      await look('end', '#lobby');
      expect(Object.entries(small).filter(([, those]) => those.length > 0)).toEqual([]);
    });

  it('with an inn, and whoever fits in the room, what sets off is seen in the lowest phones', async ({
    expect,
    live,
  }) => {
    await live.calm();
    const { page } = live;
    await page.waitForSelector('body.touch');
    await page.tap('#create');
    await page.waitForSelector('#lobby.grown[open]');
    const code = new URL(page.url()).searchParams.get('sala')!;
    for (const name of ['Ana', 'Sole', 'Bernardina']) await live.joinRoom(code, name);
    /** All that can be pressed there is on the screen, and as large as a fingertip. */
    const fits = async (box: string, where: string): Promise<void> => {
      const hidden = () => page.$eval(box, (el) => el.scrollHeight - el.clientHeight);
      await expect.poll(hidden, { message: `${box} ${where}` }).toBe(0);
      const small = () => tooSmall(page, box);
      await expect.poll(small, { message: `${box} ${where}` }).toEqual([]);
      const out = await page.$$eval(
        `${box} :is(button, label)`,
        (all) => all.filter((el) => el.checkVisibility() && el.getBoundingClientRect().right > innerWidth).length,
      );
      expect(out, `${box} ${where}`).toBe(0);
    };
    // Also with what is chosen in the seedhouse, and with the guest of whom there is most to say.
    for (const [village, chosen, guest] of [
      [WHOLE_INN, '#going', Guest.Usual],
      [WITH_SEEDS, '#seeds', Guest.Usual],
      [WITH_BOTH, '#seeds', Guest.Glutton],
    ] as const) {
      worldOf(live).setVillage(village);
      worldOf(live).setGuest(0, guest);
      await page.waitForFunction((sel) => document.querySelector(sel)?.checkVisibility(), {}, chosen);
      const going = () => page.$eval('#going', (el) => el.textContent);
      await expect.poll(going).toContain(goesAs(guest));
      for (const [width, height] of PHONES) {
        await onPhone(page, width, height);
        await fits('#lobby', `${chosen} ${guest} ${width}x${height}`);
        if (guest === Guest.Glutton) {
          await settled(page, expect);
          const said = await going();
          expect((await page.evaluate(overText)).covered.filter((one) => said.includes(one))).toEqual([]);
        }
        if (chosen !== '#going') continue;
        await page.tap('#whoOpen');
        await page.waitForSelector('#who.grown[open]');
        await fits('#who', `${width}x${height}`);
        await page.tap('#who button');
        await page.waitForSelector('#who:not([open])');
      }
    }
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
