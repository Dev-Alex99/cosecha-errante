import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, it } from 'vitest';
import type { Later } from '../../packages/client/src/download.ts';
import type { OpenBrowser } from '../ver/browser.ts';
import { Live, hurryParts } from '../ver/live.ts';
import { sharedBrowser, sharedClient } from '../ver/shared.ts';

// The parts of the code are brought one by one, so whoever waited there for another one would hold up all the rest, and
// that other one too if it had failed. What each of them does when it fails is in code.ts.

let opened: OpenBrowser, dist: string;
beforeAll(async () => {
  dist = await sharedClient();
  opened = await sharedBrowser();
}, 60_000);
afterAll(() => opened.close());

/** Nobody plays without the first one, and the other two are brought on their own. Of the scene, see entrance.ts, of the gamepad, gamepad.ts, and of the fingers, touch.ts. */
const APART = ['play', 'solo', 'entrance', 'gamepad', 'touch'];
const PARTS = readdirSync(resolve(import.meta.dirname, '../../packages/client/src/parts'))
  .map((file) => file.replace(/\.ts$/, ''))
  .filter((name) => !APART.includes(name))
  .toSorted();
const PAGES = [0, 1, 2, 3, 4, 5, 6];
/**
 * Each part fails in three of the seven pages, and no other one in the same three. So for any two of them there is a page
 * in which the first one fails and the second one does not: if that one was waiting for it, there it is seen.
 */
const THREES = PAGES.flatMap((a) => PAGES.flatMap((b) => PAGES.map((c) => [a, b, c]))).filter(
  ([a, b, c]) => a < b && b < c,
);
const LOST = PAGES.map((page) => ({ page, lost: PARTS.filter((_, i) => THREES[i].includes(page)) }));

describe.concurrent('a part of the code that fails', { timeout: 60_000 }, () => {
  it.for(LOST)(
    'does not leave the rest waiting, and is asked for again, in page $page',
    async ({ lost }, { expect, onTestFinished }) => {
      const live = new Live(opened.browser, dist),
        errors: unknown[] = [],
        refused: string[] = [];
      // Nobody else asks for the guide.
      live.isBeginner = true;
      onTestFinished(() => live.close());
      live.meet((path, answer, give) => {
        const part = lost.find((name) => path.endsWith('.js') && path.startsWith(`/assets/${name}-`));
        if (!part) return give();
        refused.push(part);
        answer.writeHead(503).end();
      });
      await live.open(async (page) => void page.on('pageerror', (error) => errors.push(error)), true);
      await live.page.waitForFunction(() => window.__ce!.parts!.length > 2);
      await hurryParts(live.page);
      const { world } = await live.play(0);
      const { tick } = world;
      await expect.poll(live.tick).toBeGreaterThan(tick + 10);
      // Also those of the end of the journey, without going through it.
      await live.page.evaluate(() => void (window.__ce!.parts!.at(-1) as Later<string>).everything());
      const missing = () =>
        live.page.evaluate(() => [...(window.__ce!.parts!.at(-1) as Later<string>)['missing'].keys()].toSorted());
      await expect.poll(missing, { timeout: 20_000 }).toEqual(lost);
      for (const name of lost)
        await expect.poll(() => refused.filter((one) => one === name).length, { message: name }).toBeGreaterThan(1);
      expect(errors).toEqual([]);
    },
  );
});
