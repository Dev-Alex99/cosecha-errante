// Prototype of the biomes (#128): the pictures and films that help to choose their style. `node scripts/biomas.ts [what] [biome]`
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DAY_TICKS, EnemyKind, sec, type World } from '../packages/shared/src/index.ts';
import { SCENARIOS, type Scenario } from '../packages/shared/src/scenarios.ts';
import { openBrowser } from './ver/browser.ts';
import { joinPictures } from './ver/page.ts';
import { buildClient } from './ver/run.ts';
import { ScenarioServer } from './ver/server.ts';
import { Session } from './ver/session.ts';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = join(ROOT, '.verify/biomas');
const SIZE = { width: 1280, height: 720 };
const [what = 'todo', which = 'bosque,volcan,hielo'] = process.argv.slice(2);
const work = join(ROOT, '.verify/biomas-trabajo');

type At = readonly [x: number, y: number];
const play = (at: At, more: (w: World) => void = () => {}): Scenario => ({
  seed: 7,
  players: 1,
  setUp(w) {
    SCENARIOS.granja.setUp(w);
    w.enemies = [];
    const { mover } = w.players.get(0)!;
    [mover.x, mover.y] = at;
    more(w);
  },
});
const KINDS = [
  EnemyKind.Tick,
  EnemyKind.Locust,
  EnemyKind.Wasp,
  EnemyKind.Tick,
  EnemyKind.Chili,
  EnemyKind.Corn,
  EnemyKind.Pumpkin,
];
const fight = (w: World): void => {
  Object.assign(w, { night: true, day: 2, clock: sec(5) });
  KINDS.forEach((kind, i) => w.spawnEnemy(kind, Math.cos(i * 0.9) * 170, Math.sin(i * 0.9) * 110));
};
/** Nobody plays in a film of the land: nothing wakes up, nothing attacks and the beast wants for nothing. */
const calm = (w: World): void => {
  const step = w.step.bind(w);
  const plots = structuredClone(w.plots);
  const { beastHp, food } = w;
  w.step = () => {
    w.enemies = [];
    Object.assign(w, { beastHp, food });
    w.plots.forEach((plot, i) => Object.assign(plot, plots[i]));
    return step();
  };
};
const dusk = (w: World): void => {
  w.clock = DAY_TICKS - sec(0.5);
};

const CORNER: At = [-262, 84];

mkdirSync(OUT, { recursive: true });
rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
await buildClient(join(work, 'cliente'));
const { browser } = await openBrowser({ browser: 'chrome', size: SIZE }, join(work, 'perfil'));

async function visit(
  scenario: Scenario,
  query: string,
  look: (s: Session, page: import('puppeteer-core').Page) => Promise<void>,
) {
  const server = new ScenarioServer(join(work, 'cliente'));
  const tabs = await browser.createBrowserContext();
  const page = await tabs.newPage();
  await page.setViewport({ ...SIZE, deviceScaleFactor: 1 });
  const session = new Session(
    browser,
    page,
    server,
    { scenario: 'granja', steps: [], net: null, browser: 'chrome', size: SIZE, query: `/?${query}` },
    work,
  );
  session.silent = true;
  try {
    await session.open(await server.listen(), scenario, false);
    await look(session, page);
    for (const error of [...session.consoleErrors, ...server.errors]) console.log(`error: ${error}`);
  } finally {
    await tabs.close();
    server.close();
  }
}
const shot = (name: string, scenario: Scenario, query: string, ms: number): Promise<void> =>
  visit(scenario, query, async (s, page) => {
    await s.advance(ms);
    const made = await page.evaluate(() => performance.getEntriesByName('biomes')[0]?.duration);
    await page.evaluate(() => window.__ver.shown());
    writeFileSync(join(OUT, `${name}.png`), await page.screenshot());
    console.log(`${name} (${Math.round(made ?? 0)} ms para pintar el bioma al empezar)`);
  });
/** Frames in a sheet: the whole screen, or a window of it at its own size. */
const burst = (
  name: string,
  scenario: Scenario,
  query: string,
  frames: number,
  every: number,
  clip?: { x: number; y: number },
): Promise<void> =>
  visit(scenario, query, async (s, page) => {
    const pictures: { png: string; label: string }[] = [];
    const box = clip && { ...clip, width: 420, height: 300 };
    await s.advance(1500);
    for (let i = 0; i < frames; i++) {
      await s.advance(every);
      await page.evaluate(() => window.__ver.shown());
      pictures.push({
        png: await page.screenshot({ encoding: 'base64', ...(box && { clip: box }) }),
        label: `+${Math.round((i + 1) * every)} ms`,
      });
    }
    const desk = await browser.newPage();
    const cell = box ? { width: 420, height: 300 } : { width: 640, height: 360 };
    writeFileSync(
      join(OUT, `${name}.png`),
      Buffer.from(await desk.evaluate(joinPictures, pictures, box ? 3 : 2, cell), 'base64'),
    );
    await desk.close();
    console.log(name);
  });
const film = (
  name: string,
  scenario: Scenario,
  query: string,
  seconds: number,
  act?: (s: Session, second: number) => Promise<void>,
): Promise<void> =>
  visit(scenario, query, async (s, page) => {
    const folder = join(work, name);
    mkdirSync(folder, { recursive: true });
    const FPS = 30;
    for (let i = 0; i < seconds * FPS; i++) {
      if (i % (FPS / 2) === 0) await act?.(s, i / FPS);
      await s.advance(1000 / FPS);
      await page.evaluate(() => window.__ver.shown());
      writeFileSync(
        join(folder, `${String(i).padStart(4, '0')}.png`),
        await page.screenshot({ optimizeForSpeed: true }),
      );
    }
    const made = spawnSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-framerate',
      String(FPS),
      '-i',
      join(folder, '%04d.png'),
      '-c:v',
      'libx264',
      '-crf',
      '17',
      '-preset',
      'slow',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      join(OUT, `${name}.mp4`),
    ]);
    if (made.status !== 0) console.log(String(made.stderr));
    rmSync(folder, { recursive: true, force: true });
    console.log(name);
  });

const wants = (kind: string): boolean => what === 'todo' || what.split(',').includes(kind);
try {
  for (const b of which.split(',')) {
    if (wants('dia')) await shot(`${b}-1-dia`, play(CORNER), `bioma=${b}`, 2600);
    if (wants('anochecer')) await shot(`${b}-2-anochecer`, play(CORNER, dusk), `bioma=${b}`, 1950);
    if (wants('noche')) await shot(`${b}-3-noche`, play(CORNER, fight), `bioma=${b}`, 2300);
    if (wants('centro')) await shot(`${b}-4-centro-dia`, play([20, 30]), `bioma=${b}`, 2600);
    if (wants('lejos')) {
      await shot(`${b}-5-entera-dia`, play([20, 30]), `bioma=${b}&vista=lejos`, 2600);
      await shot(`${b}-6-entera-noche`, play([20, 30], fight), `bioma=${b}&vista=lejos`, 2300);
    }
    if (wants('rafaga')) await burst(`${b}-7-rafaga`, play(CORNER), `bioma=${b}`, 9, 130, { x: 0, y: 420 });
    if (wants('boca')) await burst(`${b}-8-rafaga-bestia`, play([276, 4]), `bioma=${b}`, 9, 300, { x: 860, y: 190 });
    if (wants('video')) {
      const names = ['d', 'sd', 'a', 'wa'] as const;
      await film(
        `${b}-video-dia-y-noche`,
        play(CORNER, (w) => void (w.clock = DAY_TICKS - sec(6.5))),
        `bioma=${b}`,
        12,
        async (s, t) => {
          if (t % 3 === 0) await s.play({ do: 'move', to: names[(t / 3) % 4], ms: null });
        },
      );
      await film(
        `${b}-video-entera`,
        play([20, 30], (w) => void (w.clock = DAY_TICKS - sec(6))),
        `bioma=${b}&vista=lejos`,
        12,
      );
    }
  }
  const all = 'bioma=bosque,volcan,hielo';
  if (wants('paso')) {
    await burst('paso-1-rafaga-bosque-a-volcan', play([20, 30], calm), `${all}&vista=lejos&primero=1`, 8, 5000);
    await burst('paso-2-rafaga-en-el-juego', play([200, 60], calm), 'bioma=volcan,hielo&primero=1', 8, 3200);
  }
  const walk = (at: At, left: number): Scenario =>
    play(at, (w) => {
      w.clock = DAY_TICKS - sec(left);
      calm(w);
    });
  if (wants('juegovideo')) {
    await film('paso-video-en-el-juego-bosque-a-hielo', walk([150, 60], 50), 'bioma=bosque,hielo&primero=1', 30);
    await film('paso-video-en-el-juego-hielo-a-volcan', walk([150, 60], 24), 'bioma=hielo,volcan&primero=1', 30);
  }
  if (wants('pasovideo')) {
    await film('paso-video-bosque-a-volcan', walk([20, 30], 55), 'bioma=bosque,volcan&vista=lejos&primero=1', 48);
    await film('paso-video-volcan-a-hielo', walk([20, 30], 38), 'bioma=volcan,hielo&vista=lejos&primero=1', 48);
  }
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
process.exit();
