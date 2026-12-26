import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Browser } from 'puppeteer-core';
import type { Measures } from './budgets.ts';

const ART = /^\.(png|webp|avif|jpg|svg|json)$/;
const AUDIO = /^\.(ogg|opus|mp3|m4a|webm|wav)$/;

/** Opens the production build as a player would and adds up what it asks for. */
export async function measureDownload(browser: Browser, url: string, dist: string): Promise<Measures> {
  const kB = { code: 0, art: 0, audio: 0 };
  const seen = new Set<string>();
  const problems: string[] = [];
  const page = await browser.newPage();
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('response', (response) => {
    const { origin, pathname } = new URL(response.url());
    if (origin !== url || seen.has(pathname)) return;
    seen.add(pathname);
    if (!response.ok()) {
      problems.push(`${pathname}: ${response.status()}`);
      return;
    }
    const bytes = readFileSync(join(dist, pathname === '/' ? 'index.html' : pathname));
    const type = ART.test(extname(pathname)) ? 'art' : AUDIO.test(extname(pathname)) ? 'audio' : 'code';
    // Fonts, pictures and sound are already compressed.
    kB[type] += Math.min(bytes.length, gzipSync(bytes).length) / 1000;
  });
  try {
    await page.goto(url, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#stage canvas', { timeout: 10_000 });
    const initial = kB.code + kB.art + kB.audio;
    const files = seen.size;
    await page.click('#solo');
    await page.waitForNetworkIdle({ idleTime: 300 });
    if (problems.length > 0) throw new Error(`el build de producción falla: ${problems[0]}`);
    return {
      code: { value: kB.code },
      art: { value: kB.art },
      initial: { value: initial, note: `${files} archivos` },
      audio: { value: kB.audio },
    };
  } finally {
    await page.close();
  }
}
