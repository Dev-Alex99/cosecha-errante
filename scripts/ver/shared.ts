import { mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { guard } from '../orphans.ts';
import { SOFTWARE_GPU, openBrowser, type OpenBrowser } from './browser.ts';
import type { BrowserName } from './options.ts';
import { buildClient } from './run.ts';

// For the tests that open the game. Those that run in the same process share one build and one Chrome, so one more test
// costs a page and not a browser. vitest.config.ts gives them processes that stay for the next file.

const ROOT = resolve(import.meta.dirname, '../..');
const SIZE = { width: 640, height: 360 };

const once = <T>(make: () => T): (() => T) => {
  let made: { it: T } | undefined;
  return () => (made ??= { it: make() }).it;
};

/** Nobody knows which file is the last one, so all of this lasts as long as the process. */
const folder = once(() => {
  mkdirSync(join(ROOT, '.verify'), { recursive: true });
  const path = mkdtempSync(join(ROOT, '.verify/navegador-'));
  return { path, orphans: guard(path) };
});

/** The client with the test access. Whoever wants to change it makes a copy. */
export const sharedClient = once(async (): Promise<string> => {
  const dist = join(folder().path, 'cliente');
  await buildClient(dist);
  return dist;
});

const launch = async (browser: BrowserName): Promise<OpenBrowser> => {
  const { path, orphans } = folder();
  // By software only where there is nothing else: it takes most of the machine.
  const gpu = process.env.CI ? SOFTWARE_GPU : undefined;
  const opened = await openBrowser({ browser, size: SIZE }, join(path, browser), gpu);
  orphans.watch(0, opened.browser.process()?.pid);
  return opened;
};
const chrome = once(() => launch('chrome'));

/** A window of its own in the Chrome of this process, with nothing saved from the others. Closing it leaves the rest. */
export async function sharedBrowser(): Promise<OpenBrowser> {
  const { browser } = await chrome();
  const tabs = await browser.createBrowserContext();
  return { browser, tabs, close: () => tabs.close() };
}

/** The shared Chrome, or a Firefox: all its pages share a window and would hide each other. */
export const browserFor = (name: BrowserName): Promise<OpenBrowser> =>
  name === 'chrome' ? sharedBrowser() : launch(name);
