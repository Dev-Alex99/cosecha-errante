import type { Page } from 'puppeteer-core';
import { afterAll, beforeAll, describe, test } from 'vitest';
import { storeText } from '../../packages/client/src/alerts.ts';
import {
  ARENA_RX,
  ARENA_RY,
  BARN,
  BARN_MOST,
  BEAST,
  Crop,
  DAY_TICKS,
  EnemyKind,
  NESTS,
  NIGHT_TICKS,
  PLOTS,
  Stage,
} from '../../packages/shared/src/index.ts';
import { unwatched, type OpenBrowser } from '../ver/browser.ts';
import { LONGEST_HANDS, OF_A_BOSS, fillScreen, findCollisions, resize } from '../ver/filled.ts';
import { Live } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// What only a browser knows of the interface: where each thing ends up, and what the player can get to.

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

/** All the parts of the interface that stay on the screen while playing. */
const PARTS = ['beast', 'trip', 'alarm', 'mine', 'slots', 'hint', 'cards'];

/** Of those parts, the ones that say something now. */
const readShown = (ids: string[]): string[] =>
  ids.filter((id) => {
    const el = document.querySelector(`#${id}`)!;
    return el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0;
  });

/** Where to put a nest so that it is behind that part: as near to the middle of the shell as the part reaches. */
const findSpot = (id: string) => {
  const { view } = window.__ce!;
  const { left, top, right, bottom } = document.querySelector(`#${id}`)!.getBoundingClientRect();
  const a = view.screenToWorld(left, top),
    b = view.screenToWorld(right, bottom);
  const y = Math.max(a.y, Math.min(b.y, 0));
  // Its feet are at its place, and all of it is above them.
  return { x: Math.max(a.x, Math.min(b.x, 0)), y: y > 0 ? y + 12 : y };
};

/** How a part of the interface is on the screen, by what the browser shows and not by what the game believes. */
const readPart = (id: string) => {
  const { view, game } = window.__ce!;
  const part = document.querySelector(`#${id}`)!;
  const { left, top, right, bottom } = part.getBoundingClientRect();
  const a = view.screenToWorld(left, top),
    b = view.screenToWorld(right, bottom);
  // The drawing of a nest: 35 units wide and 26 tall, with its feet a little under its place.
  const covers =
    right > left &&
    [...game!.latest!.enemies.values()].some(({ x, y }) => x + 17 > a.x && x - 17 < b.x && y + 4 > a.y && y - 22 < b.y);
  const all = [part, ...part.querySelectorAll('*')];
  const opacity = (one: Element | null): number =>
    one ? Number(getComputedStyle(one).opacity) * opacity(one.parentElement) : 1;
  /** How much each thing that is behind some words hides: a plain colour, or the leaf painted under them. */
  const grounds = all.flatMap((one) => {
    const [plain, leaf] = [getComputedStyle(one), getComputedStyle(one, '::before')];
    const [, , , alpha = '1'] = plain.backgroundColor.match(/[\d.]+/g)!;
    return [
      Number(alpha) * opacity(one),
      ...(leaf.borderImageSource === 'none' ? [] : [Number(leaf.opacity) * opacity(one)]),
    ];
  });
  /** What grows there, which says how much there is left, or how far. */
  const fills = [...part.querySelectorAll('.bar > i, #route > i')].map(opacity);
  const written = all.filter((one) => one.children.length === 0 && one.textContent.trim() !== '');
  return {
    covers,
    /** Whether what is behind is seen through them. */
    background: grounds.every((alpha) => alpha <= 0.35),
    fills: fills.every((alpha) => alpha >= 0.5 && alpha < 0.8),
    /** The least visible thing that has to be read. */
    text: Math.min(...written.map(opacity)),
  };
};

/** The camera gets there little by little, in frames: a busy machine draws few of them in a given time. */
const settled = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    const { view } = window.__ce!;
    const frame = () => new Promise(requestAnimationFrame);
    // The first one that knows the new size.
    await frame();
    await frame();
    // It moves in whole pixels: near the end some frames go by without any.
    for (let still = 0, before = { x: NaN, y: NaN }; still < 10;) {
      await frame();
      const now = view.screenToWorld(0, 0);
      still = now.x === before.x && now.y === before.y ? still + 1 : 0;
      before = now;
    }
  });

describe.concurrent('the screen', { timeout: 60_000 }, () => {
  it('the frames per second are only for whoever asks', async ({ expect, live, onTestFinished }) => {
    const readStats = (page: Page): Promise<string> => page.$eval('#stats', (el) => el.textContent);
    const other = await opened.browser.createBrowserContext();
    onTestFinished(() => other.close());
    const asked = await unwatched(await other.newPage());
    await asked.goto(new URL('/?fps', live.page.url()).href);
    await expect.poll(() => readStats(asked)).toMatch(/^\d+ fps$/);
    // It has been open for longer than the one that already shows them.
    expect(await readStats(live.page)).toBe('');
  });

  it('what the beast teaches covers nothing else that has to be read', async ({ expect, live }) => {
    await live.forget();
    await live.play(0);
    const { page } = live;
    const wrong: string[] = [];
    for (const [width, height] of [
      [1280, 720],
      [844, 390],
      [640, 360],
      [390, 844],
    ]) {
      await resize(page, width, height);
      await page.waitForSelector('#lesson.on');
      await settled(page);
      wrong.push(
        ...(await page.evaluate(findCollisions, ['lesson', ...(await page.evaluate(readShown, PARTS))])).map(
          (at) => `${width}x${height} ${at}`,
        ),
      );
    }
    expect(wrong).toEqual([]);
  });

  it('over a ripe plant it is read that the key harvests, though the beast asks to plant beside it', async ({
    expect,
    live,
  }) => {
    await live.forget();
    const { world } = await live.play(0);
    const { mover } = world.players.get(0)!,
      plant = { crop: Crop.Corn, t: 0, patience: 1, compost: false, wild: false, frozen: false };
    // The beast asks for nothing while the land is being said, and a ripe plant does not wait for that.
    await live.page.waitForSelector('#banner.show');
    await live.page.waitForSelector('#banner:not(.show)');
    // Nothing else to ask for: it is full, and only one bed is empty.
    world.food = BEAST.foodMax;
    world.enemies = [];
    for (let i = 0; i < PLOTS.length; i++) world.plots[i] = { ...plant, stage: Stage.Growing };
    world.plots[0] = { ...plant, stage: Stage.Empty };
    world.plots[1] = { ...plant, stage: Stage.Ripe };
    const read = () =>
      live.page.evaluate(() =>
        ['lesson', 'hint'].map((id) => {
          const el = document.getElementById(id)!;
          return getComputedStyle(el).visibility === 'visible' ? el.textContent : null;
        }),
      );
    Object.assign(mover, { x: PLOTS[1].x, y: PLOTS[1].y + 12 });
    await expect
      .poll(read, { timeout: 20_000 })
      .toEqual([expect.stringContaining('Planta aquí'), expect.stringContaining('Cosechar')]);
    Object.assign(mover, { x: PLOTS[0].x, y: PLOTS[0].y + 12 });
    await expect.poll(read).toEqual([expect.stringContaining('Planta aquí'), null]);
  });

  it('with all there is to say at once, no part of the interface is over another', async ({
    expect,
    live: { page },
  }) => {
    const wrong: string[] = [];
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [1279, 720],
      [1101, 620],
      [1024, 768],
      [844, 390],
      [821, 500],
      [820, 500],
      [770, 500],
      [761, 500],
      [760, 500],
      [640, 360],
      [390, 844],
    ]) {
      await resize(page, width, height);
      for (const hand of LONGEST_HANDS) {
        // The slots are made on loading; the rest is what the game would write in them.
        await page.evaluate(fillScreen, storeText([BARN, 0, 0], BARN, true), hand);
        // The hint gives its place to the lands, and in a narrow window to any card.
        const isHidden = hand.key === 'road' || width <= 820 || height <= 420,
          over = await page.evaluate(
            findCollisions,
            PARTS.filter((id) => id !== 'hint' || !isHidden),
          );
        wrong.push(...over.map((what) => `${width}x${height} ${hand.key}: ${what}`));
      }
    }
    expect(wrong).toEqual([]);
  });

  it('what is said of a boss is beside the clock of its night, whatever its name is', async ({
    expect,
    live: { page },
  }) => {
    await page.evaluate(({ clock, tip }) => {
      document.querySelector('#menu')!.toggleAttribute('hidden', true);
      document.querySelector('#hud')!.toggleAttribute('hidden', false);
      document.querySelector('#clock')!.textContent = clock;
      const banner = document.querySelector('#banner')!;
      banner.textContent = tip;
      banner.classList.add('show', 'tip');
    }, OF_A_BOSS);
    const wrong: string[] = [];
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [1161, 720],
      [1160, 720],
      [1024, 768],
      [1024, 576],
      [920, 500],
      [844, 390],
      [820, 500],
      [640, 360],
      [390, 844],
    ]) {
      await resize(page, width, height);
      const over = await page.evaluate(findCollisions, ['beast', 'trip', 'banner']);
      wrong.push(...over.map((what) => `${width}x${height} ${what}`));
    }
    expect(wrong).toEqual([]);
  });

  it('what the clock says moves nothing: the browser would keep a note of each time', async ({
    expect,
    live: { page },
  }) => {
    const places = await page.evaluate(() => {
      document.querySelector('#menu')!.toggleAttribute('hidden', true);
      document.querySelector('#hud')!.toggleAttribute('hidden', false);
      return ['Día 1 · anochece en 9s', 'Noche 12 · amanece en 34s', '¡La bestia no camina: tiene hambre!'].map(
        (text) => {
          const clock = document.querySelector('#clock')!;
          clock.textContent = text;
          const { x, y, width, height } = clock.getBoundingClientRect();
          return `${x} ${y} ${width} ${height}`;
        },
      );
    });
    expect(new Set(places).size).toBe(1);
  });

  it('the cards leave the heart and its warning alone in any window', async ({ expect, live }) => {
    const { page } = live;
    await live.play(0);
    const covered: string[] = [];
    for (const [width, height] of [
      [1920, 1080],
      [1280, 720],
      [1024, 768],
      [1024, 576],
      [844, 390],
      [800, 500],
      [640, 360],
      [390, 844],
    ]) {
      await resize(page, width, height);
      const over = async (): Promise<boolean> =>
        page.evaluate(() => {
          const { view } = window.__ce!;
          const { left, top, right, bottom } = document.querySelector('#cards')!.getBoundingClientRect();
          const a = view.screenToWorld(left, top),
            b = view.screenToWorld(right, bottom);
          // The drawing of the heart: some 40 units wide and 45 tall, with its roots.
          return a.x < 20 && b.x > -20 && a.y < 15 && b.y > -30;
        });
      await settled(page);
      for (const hand of LONGEST_HANDS) {
        await page.evaluate(fillScreen, storeText([BARN, 0, 0], BARN, true), hand);
        if (await over()) covered.push(`${width}x${height} ${hand.key}`);
      }
    }
    expect(covered).toEqual([]);
  });

  it('the cards are the lowest there can be over the crops, however tall the store is', async ({ expect, live }) => {
    const { page } = live;
    await page.evaluate(fillScreen, storeText([BARN_MOST, 0, 0], BARN_MOST, true), LONGEST_HANDS[0]);
    const wrong = [];
    for (const tall of [false, true]) {
      // As with 16 places, in two rows.
      if (tall) await page.addStyleTag({ content: '#beads { height: calc(28 * var(--px)) }' });
      for (const [width, height, most = 125] of [
        // Between what is at both sides they have the least room, and what they say takes more lines. In the larger one it is
        // all the same, half as large again.
        [1920, 1080, 260],
        [1280, 720, 173],
        [1366, 650],
        [1279, 720],
        [1024, 768],
        [1024, 576],
        [853, 480],
        [844, 390],
      ]) {
        await resize(page, width, height);
        const [gap, size] = await page.evaluate(() => {
          const [cards, crops] = ['#cards', '#slots'].map((id) => document.querySelector(id)!.getBoundingClientRect());
          const beside = cards.right <= crops.left;
          return [(beside ? crops.bottom : crops.top) - cards.bottom, cards.height];
        });
        if (gap > 10 || size > most) wrong.push({ width, height, tall, gap, size });
      }
    }
    expect(wrong).toEqual([]);
  });

  it('in the narrowest window the night falls and the game goes on, also when a drawing fails', async ({
    expect,
    live,
  }) => {
    const { page } = live;
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push((e as Error).message));
    await resize(page, 390, 844);
    const { world } = await live.play(0);
    const readBanner = (): Promise<string> => page.$eval('#banner.show', (el) => el.textContent).catch(() => '');
    /** Whether what happens still gets to the screen, which nothing does once the loop of the page is broken. */
    const isAlive = async (hp: number): Promise<void> => {
      const tellApart = async (): Promise<number> => {
        // It gets better by itself, and somebody may bite.
        world.players.get(0)!.hp = hp;
        return Math.abs(hp - (await page.$eval('.bar.me', (el) => Number(el.getAttribute('aria-valuenow')))));
      };
      await expect.poll(tellApart).toBeLessThan(5);
    };
    world.clock = DAY_TICKS - 1;
    await expect.poll(readBanner).toContain('Noche 1. ');
    await isAlive(71);
    expect(errors).toEqual([]);
    // Another word, where there is room for it and nothing can be drawn.
    await resize(page, 1280, 720);
    await page.evaluate(() => {
      CanvasRenderingContext2D.prototype.putImageData = () => {
        throw new Error('no drawing');
      };
    });
    world.enemies = [];
    world.clock = NIGHT_TICKS - 1;
    await expect.poll(readBanner).toContain('Día 2');
    await isAlive(31);
    expect(errors.join()).toContain('no drawing');
  });

  it('what grows in large letters hides only what is behind its strokes', async ({ expect, live: { page } }) => {
    const covered = await page.evaluate(() => {
      const title = document.querySelector('#title')!;
      const canvas = document.createElement('canvas');
      document.querySelector('#hud')!.toggleAttribute('hidden', false);
      title.append(canvas);
      title.classList.add('show');
      return [title, canvas].flatMap((one) =>
        ['', '::before', '::after'].filter((part) => {
          const { content, backgroundImage, backgroundColor } = getComputedStyle(one, part || null);
          const there = part === '' || content !== 'none';
          return there && (backgroundImage !== 'none' || backgroundColor !== 'rgba(0, 0, 0, 0)');
        }),
      );
    });
    expect(covered).toEqual([]);
  });

  it('the alarm is never over what is said with large letters, nor over the corners', async ({
    expect,
    live: { page },
  }) => {
    const wrong: string[] = [];
    for (const [width, height] of [
      [390, 844],
      [600, 400],
      [640, 360],
      [720, 480],
      [820, 500],
      [820, 600],
      [820, 1100],
      [1280, 720],
    ]) {
      await resize(page, width, height);
      await page.evaluate(fillScreen, storeText([BARN, 0, 0], BARN, true), LONGEST_HANDS[0]);
      await page.evaluate(() => {
        const banner = document.querySelector('#banner')!;
        banner.textContent = 'La Reina huye sin un cuerno. El paso se abre';
        banner.classList.add('under', 'show');
      });
      for (const other of ['banner', 'beast', 'trip']) {
        const over = await page.evaluate(findCollisions, ['alarm', other]);
        wrong.push(...over.filter((what) => what.startsWith('alarm')).map((what) => `${width}x${height} ${what}`));
      }
    }
    expect(wrong).toEqual([]);
  });

  it.for([
    [1280, 720],
    [1920, 1080],
  ])(
    'at %ix%i the interface leaves the nests free, and what gets behind is seen',
    async ([width, height], { expect, live }) => {
      const { page } = live;
      await resize(page, width, height);
      const { world } = await live.play(0);
      const { mover } = world.players.get(0)!;
      const ring = Array.from({ length: 24 }, (_, i) => {
        const a = (i / 24) * 2 * Math.PI;
        return { x: Math.cos(a) * ARENA_RX * NESTS.ring, y: Math.sin(a) * ARENA_RY * NESTS.ring };
      });
      const put = async (spots: { x: number; y: number }[], loose = false): Promise<void> => {
        world.enemies = [];
        for (const { x, y } of spots) world.spawnEnemy(EnemyKind.Nest, x, y);
        if (loose) world.spawnEnemy(EnemyKind.Corn, -290, 60)!.state = 'loose';
        const { tick } = world;
        await expect.poll(live.tick).toBeGreaterThan(tick + 6);
      };
      await put(ring);
      // The camera is still on its way to the player when the game starts.
      let before = '';
      const hasStopped = async (): Promise<boolean> => {
        const last = before;
        before = await page.evaluate(() => JSON.stringify(window.__ce!.view.screenToWorld(0, 0)));
        return before === last;
      };
      await expect.poll(hasStopped, { interval: 200 }).toBe(true);
      const over = await Promise.all(PARTS.map((id) => page.evaluate(readPart, id)));
      expect(PARTS.filter((_, i) => over[i].covers)).toEqual([]);
      await page.evaluate(fillScreen, storeText([BARN, 0, 0], BARN, true), LONGEST_HANDS[0]);
      // With all there is to say some reach the nests: they are seen through all but the alarm, which never fades, and the
      // cards, which are read to choose.
      const inTheWay = async (): Promise<string[]> => {
        const full = await Promise.all(PARTS.map((id) => page.evaluate(readPart, id)));
        return PARTS.filter((_, i) => full[i].covers && !(full[i].background && full[i].fills && full[i].text === 1));
      };
      await expect.poll(inTheWay).toEqual(['alarm', 'cards']);

      // From the other side of the shell the camera leaves each part over something. The ground is full of what does not
      // fit, so that the store says all it can.
      world.dropPickup(Crop.Corn, 0, 0);
      for (const [id, player] of [
        ['beast', { x: 120, y: 130 }],
        ['trip', { x: -120, y: 130 }],
        ['mine', { x: 120, y: -130 }],
        ['slots', { x: -120, y: -130 }],
        ['hint', { x: PLOTS[0].x, y: PLOTS[0].y }],
        ['cards', { x: 120, y: -130 }],
      ] as const) {
        Object.assign(mover, player);
        const look = async () => {
          await put([await page.evaluate(findSpot, id)]);
          return page.evaluate(readPart, id);
        };
        // Its background goes away and what there is to read stays.
        await expect
          .poll(look, { message: id })
          .toEqual({ covers: true, background: id !== 'cards', fills: true, text: 1 });
      }

      // The same goes for what explains something in the middle of a fight. Something else can end it before this looks.
      Object.assign(mover, { x: 0, y: 30 });
      const lookAtBanner = async () => {
        await put([await page.evaluate(findSpot, 'banner')]);
        await page.evaluate(() => {
          const banner = document.querySelector('#banner')!;
          banner.textContent = 'Las plantas despiertas dejan savia al morir. Con 2, cada uno elige una mejora';
          banner.classList.add('show', 'tip');
        });
        return page.evaluate(readPart, 'banner');
      };
      await expect.poll(lookAtBanner).toMatchObject({ covers: true, background: true, text: 1 });

      // What cannot wait stays as it is. The plant soon finds the player on its way and nothing more is said about it, so it
      // starts again before each look.
      Object.assign(mover, { x: 40, y: 30 });
      const lookAtAlarm = async () => {
        await put([await page.evaluate(findSpot, 'alarm')], true);
        return page.evaluate(readPart, 'alarm');
      };
      await expect.poll(lookAtAlarm).toMatchObject({ covers: true, background: false, text: 1 });
    },
  );
});
