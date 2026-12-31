import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Browser } from 'puppeteer-core';
import type { SoundName } from '../../packages/client/src/sound/sounds.ts';
import { SCENARIOS } from '../../packages/shared/src/scenarios.ts';
import { openBrowser, unwatched, type OpenBrowser } from '../ver/browser.ts';
import { parseOptions } from '../ver/options.ts';
import { buildClient } from '../ver/run.ts';
import { ScenarioServer } from '../ver/server.ts';
import { Session } from '../ver/session.ts';
import { BANDS } from './checks.ts';
import { only } from './lab.ts';
import { RATE, channelsOf, loudest, standsOut } from './measure.ts';
import { renderMix, type Order } from './page.ts';

const WORK = resolve(import.meta.dirname, '../../.verify/avisos');

/** Where warnings are hardest to hear, and how each game is played. */
type Fight = readonly [name: keyof typeof SCENARIOS, steps: string];
const FIGHTS: readonly Fight[] = [
  ['noche-48', 'esperar:9000'],
  ['noche-48', 'apuntar:100:80 disparar:9000'],
  ['noche-48', 'apuntar:-200:0 disparar:9000'],
  ['noche-48', 'mover:s apuntar:0:-100 disparar:9000'],
  ['noche-48', 'usar:3 esperar:2500 usar:3 esperar:2500 usar:2 esperar:3500'],
  ['noche-48', 'esquivar:d disparar:3000 esquivar:a disparar:3000 esquivar:w disparar:3000'],
  ['pelea-48', 'apuntar:60:0 disparar:8000'],
  ['enemigos', 'disparar:9000'],
  ['cuatro-jugadores', 'mover:w disparar:9000'],
  ['reina', 'mover:w:400 apuntar:0:-100 disparar:9000'],
  // She lays, breaks out of her gown and charges, and the last one does it all with a whole team shooting.
  ['reina-se-rompe', 'apuntar:90:-40 disparar:9000'],
  ['reina-embiste-4', 'apuntar:-40:-110 disparar:9000'],
  ['ultima-reina-4', 'apuntar:60:-60 disparar:9000'],
  ['ultima-reina-embiste', 'apuntar:90:-30 disparar:9000'],
];

export interface Warning {
  fight: string;
  at: number;
  name: SoundName;
  /** In how many thirds of an octave it is over everything else. */
  bands: number;
  /** Its loudest moment next to that of the rest, in dB. */
  over: number;
  ok: boolean;
}

async function listen(session: Session, fight: string): Promise<Warning[]> {
  const orders = session.heard.filter((one): one is typeof one & Order => one.what !== 'refused');
  const mix = async (some: Order[], seconds: number, loops: boolean): Promise<Float32Array[]> =>
    channelsOf(await session.evaluate(renderMix, some, seconds, { limited: false, loops }));
  // Two at once are not told apart, and there is no need to: both say the same.
  const rest = await mix(
    only(orders, ({ voice }) => !voice.aimed),
    session.time / 1000,
    true,
  );
  const found: Warning[] = [];
  for (const one of session.heard) {
    if (one.what !== 'voice' || !one.voice.aimed) continue;
    const { id, seconds, rate } = one.voice;
    // Whoever made it died, and the blow never came.
    if (session.heard.some((other) => other.what === 'stop' && other.id === id)) continue;
    const end = one.at + seconds / rate;
    if (end > session.time / 1000) continue;
    // Nothing turns it down, so by itself it is the same as in the middle of all the rest.
    const warning = await mix([{ at: 0, what: 'voice', voice: one.voice }], end - one.at, false);
    const others = rest.map((c) => c.subarray(Math.round(one.at * RATE), Math.round(end * RATE)));
    const bands = standsOut(warning, others);
    found.push({
      fight,
      at: one.at,
      name: one.name,
      bands,
      over: loudest(warning) - loudest(others),
      ok: bands >= BANDS,
    });
  }
  return found;
}

/** Games at once: each one spends most of its time waiting for the page. */
const AT_ONCE = 3;

async function playFight(browser: Browser, dist: string, [name, steps]: Fight): Promise<Warning[]> {
  const options = parseOptions([name, '--pasos', steps, '--tam', '640x360']);
  const server = new ScenarioServer(dist);
  // A window of its own: a hidden tab does not even load the game.
  const tabs = await browser.createBrowserContext();
  try {
    const url = await server.listen();
    const page = await unwatched(await tabs.newPage());
    const session = new Session(browser, page, server, options, WORK);
    await session.open(url, SCENARIOS[name], true);
    for (const step of options.steps) if (step.do !== 'capture') await session.play(step);
    return await listen(session, `${name} (${steps})`);
  } finally {
    await tabs.close().catch(() => {});
    server.close();
  }
}

/** Plays those games in a real browser and listens to every warning against whoever plays. */
export async function measureWarnings(fights: readonly Fight[] = FIGHTS): Promise<Warning[]> {
  rmSync(WORK, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  const dist = join(WORK, 'cliente');
  let opened: OpenBrowser | undefined;
  try {
    await buildClient(dist);
    opened = await openBrowser({ browser: 'chrome', size: { width: 640, height: 360 } }, join(WORK, 'perfil'));
    const { browser } = opened;
    const found: Warning[][] = [];
    const waiting = [...fights.entries()];
    const playNext = async (): Promise<void> => {
      for (let next = waiting.shift(); next; next = waiting.shift())
        found[next[0]] = await playFight(browser, dist, next[1]);
    };
    await Promise.all(Array.from({ length: AT_ONCE }, playNext));
    return found.flat();
  } finally {
    await opened?.close().catch(() => {});
    rmSync(WORK, { recursive: true, force: true, maxRetries: 3 });
  }
}
