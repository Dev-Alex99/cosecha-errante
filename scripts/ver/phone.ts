import type { Page } from 'puppeteer-core';
import type { World } from '../../packages/shared/src/index.ts';
import type { Live } from './live.ts';

/** For the tests that play with the fingers: how wide and high each phone is, lying on its side. */
export const PHONES = [
  [844, 390],
  [667, 375],
  [780, 300],
  [740, 320],
  [568, 320],
];
export const onPhone = (page: Page, width = 844, height = 390): Promise<void> =>
  page.setViewport({ width, height, hasTouch: true, isMobile: true });

/** The middle of what there is there, in px. */
export const middle = (page: Page, sel: string): Promise<[number, number]> =>
  page.$eval(sel, (el) => {
    const { left, top, width, height } = el.getBoundingClientRect();
    return [left + width / 2, top + height / 2] as [number, number];
  });
export const touch = async (page: Page, sel: string) => page.touchscreen.touchStart(...(await middle(page, sel)));
export async function tap(page: Page, sel: string): Promise<void> {
  await (await touch(page, sel)).end();
}

/** Of the room in which that page is. */
export const worldOf = ({ page, manager }: Live): World =>
  manager.rooms.get(new URL(page.url()).searchParams.get('sala')!)!.host.world;
