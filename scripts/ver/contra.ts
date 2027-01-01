import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { PNG } from 'pngjs';
import type { Page } from 'puppeteer-core';
import type { Scenario } from '../../packages/shared/src/scenarios.ts';
import { handOver } from '../luz/picture.ts';
import { stateDifferences, type Difference } from '../repetir/compare.ts';
import { findCommit, hasOtherModules, isBehind, unpackGame } from '../repetir/versions.ts';
import { closePart, isMine, openPart, readParts } from '../share/parts.ts';
import { EXACT_GPU, openBrowser, withoutCard, type OpenBrowser } from './browser.ts';
import { changeBetween, encode, startFilm, upright, type Change, type Still } from './film.ts';
import type { Contest, Options } from './options.ts';
import { ScenarioServer } from './server.ts';
import { Session } from './session.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, '.verify/ver/contra');
/** Where each part is left. */
export const PARTS = join(ROOT, '.verify/partes');

/** Scenarios at once in a machine of CI, which nobody else is using: drawing one leaves a core free. */
const LANES = 2;

/** What the tests change. The command line cannot reach it. */
export interface Lab {
  out?: string;
  /** Two clients of this copy already built, instead of taking the base out of its commit and building both. */
  dist?: { base: string; here: string };
  open?: () => Promise<OpenBrowser>;
  parts?: string;
}

export interface Report {
  ok: boolean;
  text: string;
}

/** One version of the game: its client, its server and its rules. Only the bench of the page is always the one of this copy. */
interface Version {
  name: string;
  dist: string;
  scenarios: Record<string, Scenario>;
  Server: typeof ScenarioServer;
  readState: (typeof import('../../packages/shared/src/hash.ts'))['readState'];
}

async function loadVersion(name: string, root: string, dist: string): Promise<Version> {
  const load = (path: string): Promise<unknown> => import(pathToFileURL(join(root, path)).href);
  const { buildClient } = (await load('scripts/ver/run.ts')) as typeof import('./run.ts');
  const { ScenarioServer: Server } = (await load('scripts/ver/server.ts')) as typeof import('./server.ts');
  const { SCENARIOS } = (await load(
    'packages/shared/src/scenarios.ts',
  )) as typeof import('../../packages/shared/src/scenarios.ts');
  const { readState } = (await load(
    'packages/shared/src/hash.ts',
  )) as typeof import('../../packages/shared/src/hash.ts');
  if (!existsSync(dist)) await buildClient(dist);
  return { name, dist, scenarios: SCENARIOS, Server, readState };
}

/**
 * Runs in the page. Puts in place of the interface a copy that does not move, and hides the drawing. What is halfway
 * through an animation cannot be photographed: with the same bar at the same length, Chrome paints its edge in two ways.
 */
export async function showStill(): Promise<void> {
  const shown = [...document.body.children].filter((one) => one instanceof HTMLElement);
  const screens = shown.filter(({ id }) => id !== 'stage');
  const moving = document.getAnimations().map(({ effect }) => effect as KeyframeEffect);
  const copies = screens.map((one) => one.cloneNode(true) as HTMLElement);
  // What comes before or after an element has no style to write on, only rules. Without them the copy would start its
  // animation again, with the clock of the browser, and no two pictures would be the same.
  const rules = ['[data-still]{&,*{&::before,&::after{animation:none!important;transition:none!important}}}'];
  for (const [i, one] of screens.entries()) {
    copies[i].dataset.still = '';
    const parts = [copies[i], ...copies[i].querySelectorAll<HTMLElement>('*')];
    for (const [j, original] of [one, ...one.querySelectorAll('*')].entries()) {
      const part = parts[j];
      Object.assign(part.style, { animation: 'none', transition: 'none' });
      for (const effect of moving.filter(({ target, pseudoElement }) => target === original && !pseudoElement))
        for (const name of Object.keys(effect.getKeyframes()[0]))
          if (name in part.style) Object.assign(part.style, { [name]: Reflect.get(getComputedStyle(original), name) });
      for (const effect of moving.filter(({ target, pseudoElement }) => target === original && pseudoElement)) {
        const { pseudoElement } = effect;
        const style = getComputedStyle(original, pseudoElement);
        const stopped = Object.keys(effect.getKeyframes()[0])
          .filter((name) => name in part.style)
          .map((name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`))
          .map((name) => `${name}:${style.getPropertyValue(name)}!important`);
        part.dataset.stopped ??= String(rules.length);
        rules.push(`[data-stopped="${part.dataset.stopped}"]${pseudoElement}{${stopped.join(';')}}`);
      }
      // Of all those with the same name only one can be chosen, and it would be the one of the copy.
      if (part instanceof HTMLInputElement) part.name = '';
      // The copy of an icon is empty.
      if (original instanceof HTMLCanvasElement && original.width > 0)
        (part as HTMLCanvasElement).getContext('2d')!.drawImage(original, 0, 0);
    }
  }
  for (const one of shown) one.style.visibility = 'hidden';
  const sheet = document.createElement('style');
  sheet.textContent = rules.join('\n');
  document.head.append(sheet);
  document.body.append(...copies);
  const back = (): void => {
    for (const added of [sheet, ...copies]) added.remove();
    for (const one of shown) one.style.visibility = '';
  };
  document.addEventListener('still-seen', back, { once: true });
  await window.__ver.shown();
}

/** Where both versions wait for each other after each frame. When one fails, the other must not wait for ever. */
class Meeting {
  private waiting: PromiseWithResolvers<void> | null = null;
  private failure: Error | null = null;
  private readonly look: () => Promise<void>;

  /** `look` runs when both are there. */
  constructor(look: () => Promise<void>) {
    this.look = look;
  }

  async arrive(): Promise<void> {
    if (this.failure) throw this.failure;
    const { waiting } = this;
    if (!waiting) {
      this.waiting = Promise.withResolvers();
      await this.waiting.promise;
      return;
    }
    await this.look();
    this.waiting = null;
    waiting.resolve();
  }

  /** Runs what one of them does and, if it fails, the other one fails too. */
  async join(name: string, work: Promise<void>): Promise<void> {
    try {
      await work;
    } catch (cause) {
      this.failure ??= new Error(`${name}: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
      this.waiting?.reject(this.failure);
      throw this.failure;
    }
  }
}

/** One version playing a scenario. */
class Player {
  readonly version: Version;
  readonly server: ScenarioServer;
  readonly session: Session;
  private readonly page: Page;

  private constructor(version: Version, server: ScenarioServer, session: Session, page: Page) {
    this.version = version;
    this.server = server;
    this.session = session;
    this.page = page;
  }

  static async open(version: Version, { browser }: OpenBrowser, options: Options, dir: string): Promise<Player> {
    const server = new version.Server(version.dist);
    // With a window of its own, each one also has its own process.
    const page = await (await browser.createBrowserContext()).newPage();
    await page.setViewport({ ...options.size, deviceScaleFactor: 1 });
    mkdirSync(dir, { recursive: true });
    return new Player(version, server, new Session(browser, page, server, options, dir), page);
  }

  async start(scenario: Scenario): Promise<void> {
    await this.session.open(await this.server.listen(), scenario, true);
    await this.page.evaluate(startFilm);
    // The film reads the drawing itself. To show it as well, without a graphics card, is a tenth of all the time.
    await this.page.addStyleTag({ content: '#stage { visibility: hidden !important }' });
    this.session.paint = 'all';
  }

  frame(): Promise<string> {
    return this.page.evaluate(() => window.__film);
  }

  async picture(): Promise<Still> {
    const { width, height, base64 } = await this.page.evaluate(handOver);
    return upright({ width, height, data: Buffer.from(base64, 'base64') });
  }

  state(): unknown {
    return this.version.readState(this.server.world);
  }

  /** The interface alone: over a drawing that changes, nobody could tell whether it changes too. */
  async screen(): Promise<Buffer> {
    await this.page.evaluate(showStill);
    const png = Buffer.from(await this.page.screenshot());
    await this.page.evaluate(() => document.dispatchEvent(new Event('still-seen')));
    return png;
  }

  /** What went wrong, although the scenario got to its end. */
  error(): string | undefined {
    return this.session.consoleErrors[0] ?? this.server.errors[0];
  }

  async close(): Promise<void> {
    await this.page.browserContext().close();
    this.server.close();
  }
}

const seconds = (ms: number): string => (ms / 1000).toFixed(1);
const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;
const MORE = '          ';

function explain({ pixels, most, box: { left, top, right, bottom } }: Change): string {
  return `${plural(pixels, 'píxel').replace('píxels', 'píxeles')} entre ${left},${top} y ${right},${bottom}; el que más, ${most} de 255`;
}

/** Whether the drawing is all that changes, or the enemies, say, are already in another place. */
function explainRules([first, ...rest]: Difference[]): string {
  if (!first) return 'la partida va igual: solo cambia el dibujo';
  const more = rest.length === 0 ? '' : ` y ${plural(rest.length, 'campo')} más`;
  return `la partida ya no es la misma: ${first.field}, ${first.base} en la base y ${first.here} aquí${more}`;
}

/** Which frames, and after which steps the interface, are not the same in both versions. By their number. */
interface Changed {
  frames: Set<number>;
  screens: Set<number>;
}

interface First {
  frame: number;
  ms: number;
  change: Change;
  rules: Difference[];
}

interface Seen {
  frames: number;
  changed: Changed;
  /** The first frame that changes. Only of those that were asked about. */
  first: First | null;
  /** The first change of the interface. */
  screen: Pick<First, 'ms' | 'change'> | null;
  /** What the picture does not tell. */
  notes: string[];
}

/**
 * Both versions play a scenario at once. Without `suspects` it only takes note of what changes; with them, only those
 * count, and the first one is left in pictures.
 */
async function playBoth(
  versions: Version[],
  opened: OpenBrowser,
  options: Options,
  dir: string,
  suspects: Changed | null,
): Promise<Seen> {
  const name = options.scenario;
  const changed: Changed = { frames: new Set(), screens: new Set() };
  const seen: Seen = { frames: 0, changed, first: null, screen: null, notes: [] };
  const players: Player[] = [];
  try {
    for (const version of versions)
      players.push(await Player.open(version, opened, options, join(dir, '.capturas', version.name)));
    const [base, here] = players;
    /** What both say, the base first. */
    const both = <T>(ask: (player: Player) => T): [T, T] => [ask(base), ask(here)];
    const meeting = new Meeting(async () => {
      const frame = ++seen.frames;
      const [before, now] = await Promise.all(both((p) => p.frame()));
      if (before === now || (suspects && !suspects.frames.has(frame))) return;
      changed.frames.add(frame);
      if (!suspects || seen.first) return;
      const pictures = await Promise.all(both((p) => p.picture()));
      const change = changeBetween(...pictures)!;
      seen.first = { frame, ms: here.session.time, change, rules: stateDifferences(...both((p) => p.state())) };
      writeFileSync(join(dir, 'distinto.png'), change.png);
      versions.forEach((version, i) => writeFileSync(join(dir, `${version.name}.png`), encode(pictures[i])));
    });
    const together = (work: (player: Player) => Promise<void>): Promise<unknown> =>
      Promise.all(players.map((player) => meeting.join(player.version.name, work(player))));

    if (!base.version.scenarios[name]) seen.notes.push(`la base no tiene ${name}: ha jugado el de esta copia`);
    await together((p) => p.start(p.version.scenarios[name] ?? here.version.scenarios[name]));
    for (const { session } of players) session.watch = () => meeting.arrive();
    for (const [number, step] of options.steps.entries()) {
      await together((p) => p.session.play(step));
      const [was, is] = await Promise.all(both((p) => p.screen()));
      const change = was.equals(is) ? null : changeBetween(PNG.sync.read(was), PNG.sync.read(is));
      if (!change || (suspects && !suspects.screens.has(number))) continue;
      changed.screens.add(number);
      if (!suspects || seen.screen) continue;
      seen.screen = { ms: here.session.time, change };
      writeFileSync(join(dir, 'interfaz.png'), change.png);
    }
    for (const player of players) {
      const error = player.error();
      if (error !== undefined) throw new Error(`${player.version.name}: ${error}`);
    }

    const rules = stateDifferences(...both((p) => p.state()));
    if (rules.length > 0 && !seen.first) seen.notes.push(`al acabar, ${explainRules(rules)}`);
    const [before, now] = both(({ session }) => session.heard.map((one) => JSON.stringify(one)));
    const sound = Array.from({ length: Math.max(before.length, now.length) }, (_, i) => i).find(
      (i) => before[i] !== now[i],
    );
    if (sound !== undefined) {
      const { at } = here.session.heard[sound] ?? base.session.heard[sound];
      seen.notes.push(`suena distinto desde los ${seconds(at * 1000)} s; pnpm ver deja cada sonido en estado.json`);
    }
    return seen;
  } finally {
    for (const player of players) await player.close();
    rmSync(join(dir, '.capturas'), { recursive: true, force: true });
  }
}

/** What came of a scenario, and how it is told. */
interface Outcome {
  scenario: string;
  how: 'same' | 'other' | 'failed';
  frames: number;
  lines: string[];
}

/**
 * What changes and what to look at. A frame counts when it changes again by playing the same again: what really changes
 * always does, even if it is one pixel in one frame. What does not is the graphics driver (see `EXACT_GPU`), and another
 * card may have its own.
 */
async function compareGame(
  versions: Version[],
  opened: OpenBrowser,
  options: Options,
  dir: string,
  shown: string,
): Promise<Outcome> {
  const suspects = await playBoth(versions, opened, options, dir, null);
  const { frames, screens } = suspects.changed;
  const doubts = frames.size + screens.size;
  const seen = doubts === 0 ? suspects : await playBoth(versions, opened, options, dir, suspects.changed);
  const ok = !seen.first && !seen.screen;
  const lines = describe(options.scenario, shown, seen);
  if (ok && doubts > 0) {
    const which = doubts === 1 ? 'uno cambió' : `${doubts} cambiaron`;
    lines[0] += ` · ${which} en una sola de las dos veces: suele ser la tarjeta gráfica, no el código`;
  }
  return { scenario: options.scenario, how: ok ? 'same' : 'other', frames: seen.frames, lines };
}

/** `dir`: where its pictures will be for whoever reads it. */
function describe(name: string, dir: string, { frames, changed, first, screen, notes }: Seen): string[] {
  const file = (picture: string): string => relative(ROOT, join(dir, picture));
  const ORDER = 'arriba la base, en medio esta copia, abajo lo que cambia';
  const lines: string[] = [];
  if (first)
    lines.push(
      `DISTINTO  ${name} · desde el cuadro ${first.frame}, a los ${seconds(first.ms)} s · cambian ${changed.frames.size} de ${frames} cuadros`,
      `${MORE}${explain(first.change)}`,
      `${MORE}${explainRules(first.rules)}`,
      `${MORE}${file('distinto.png')}: ${ORDER}. Enteros: base.png y aqui.png`,
    );
  if (screen)
    lines.push(
      `DISTINTO  ${name} · la interfaz, a los ${seconds(screen.ms)} s`,
      `${MORE}${explain(screen.change)}`,
      `${MORE}${file('interfaz.png')}: ${ORDER}`,
    );
  if (lines.length === 0) lines.push(`igual     ${name} · ${plural(frames, 'cuadro')}`);
  return [...lines, ...notes.map((note) => `${MORE}AVISO: ${note}`)];
}

/** What a part leaves for whoever joins them. */
interface About {
  asked: string;
  notes: string[];
  outcomes: Outcome[];
  seconds: number;
}

/** All that decides what is seen: with the same, any machine compares the same. */
const identify = (commit: string, games: readonly Options[]): string =>
  JSON.stringify({ base: commit, here: findCommit('HEAD'), games });

function conclude({ notes, outcomes, seconds: time }: Omit<About, 'asked'>): Report {
  const count = (how: Outcome['how']): number => outcomes.filter((one) => one.how === how).length;
  const [failed, wrong] = [count('failed'), count('other')];
  const frames = outcomes.reduce((sum, one) => sum + one.frames, 0);
  const lines = [...notes, ...outcomes.flatMap((one) => one.lines)];
  const all = plural(outcomes.length, 'escenario'),
    played = `${all} · ${plural(frames, 'cuadro')} · ${time.toFixed(1)} s`;
  if (failed > 0) lines.push(`FALLO: sin comparar ${failed} de ${all}`);
  if (wrong > 0) lines.push(`DISTINTO en ${wrong} de ${played}`);
  const ok = wrong + failed === 0;
  if (ok) lines.push(`ok IGUAL en ${played}`);
  return { ok, text: lines.join('\n') };
}

/** What all the parts have seen, as if one machine had, with the pictures of each one in their place. */
function joinContest({ against, games }: Contest, folder: string, out: string): Report {
  const parts = readParts<About>(
    folder,
    'veredicto',
    (part) =>
      `${part.n} (${games
        .filter(isMine(part))
        .map(({ scenario }) => scenario)
        .join(', ')})`,
  );
  const asked = identify(findCommit(against), games),
    other = parts.find(({ about }) => about.asked !== asked);
  if (other) throw new Error(`la parte ${other.n} comparó otras versiones u otros escenarios`);
  const outcomes = games.map(({ scenario }) => {
    const seen = parts.flatMap(({ place, about }) =>
      about.outcomes.filter((one) => one.scenario === scenario).map((outcome) => ({ place, outcome })),
    );
    if (seen.length !== 1) throw new Error(`${scenario} ha llegado ${seen.length} veces: así no hay veredicto`);
    const [{ place, outcome }] = seen;
    if (existsSync(join(place, scenario))) cpSync(join(place, scenario), join(out, scenario), { recursive: true });
    return outcome;
  });
  // They ran at the same time.
  return conclude({ notes: parts[0].about.notes, outcomes, seconds: Math.max(...parts.map((p) => p.about.seconds)) });
}

/** Plays the same with this copy and with a commit, both at once, and compares every frame they draw. */
export async function contra(contest: Contest, lab: Lab = {}): Promise<Report> {
  const { against, part, joins } = contest;
  const started = performance.now();
  const out = lab.out ?? OUT;
  rmSync(out, { recursive: true, force: true });
  if (joins !== undefined)
    try {
      return joinContest(contest, joins, out);
    } catch (error) {
      return { ok: false, text: `error: ${messageOf(error)}` };
    }
  const games = part ? contest.games.filter(isMine(part)) : contest.games;
  const left = part ? openPart(part, lab.parts ?? PARTS) : out;
  const work = join(out, '.trabajo');
  mkdirSync(work, { recursive: true });
  const notes: string[] = [];
  const browsers: OpenBrowser[] = [];
  try {
    const commit = findCommit(against);
    if (isBehind(commit))
      notes.push(`AVISO: a esta rama le faltan cambios de ${against}; una diferencia puede venir de ellos`);
    if (hasOtherModules(commit))
      notes.push(
        `AVISO: ${against} usa otras dependencias. Las dos versiones juegan con las de esta copia: no se ve qué cambian`,
      );
    const old = lab.dist ? ROOT : join(work, 'base');
    if (!lab.dist) unpackGame(commit, old);
    const versions = [
      await loadVersion('base', old, lab.dist?.base ?? join(work, 'cliente-base')),
      await loadVersion('aqui', ROOT, lab.dist?.here ?? join(work, 'cliente-aqui')),
    ];
    const gpu = process.env.CI ? withoutCard() : EXACT_GPU;
    const outcomes: Outcome[] = [];
    const waiting = games.entries();
    /** Plays one scenario after another until there are none left. */
    const play = async (lane: number): Promise<void> => {
      const opened = await (lab.open?.() ?? openBrowser(contest.games[0], join(work, `perfil-${lane}`), gpu));
      browsers.push(opened);
      for (const [i, options] of waiting) {
        const { scenario } = options,
          since = performance.now();
        outcomes[i] = await compareGame(versions, opened, options, join(left, scenario), join(out, scenario)).catch(
          (error: unknown): Outcome => {
            const [reason] = messageOf(error).split('\n');
            return { scenario, how: 'failed', frames: 0, lines: [`FALLO     ${scenario} · ${reason}`] };
          },
        );
        // How long each one takes is how they should be shared out.
        if (part) console.log(`${outcomes[i].lines[0]} · ${seconds(performance.now() - since)} s`);
      }
    };
    await Promise.all(Array.from({ length: part ? Math.min(LANES, games.length) : 1 }, (_, lane) => play(lane)));
    const about = { notes, outcomes, seconds: (performance.now() - started) / 1000 };
    if (!part) return conclude(about);
    closePart<About>(left, part, { asked: identify(commit, contest.games), ...about });
    return { ok: true, text: `parte ${part.n} de ${part.of}: ${plural(games.length, 'escenario')}` };
  } catch (error) {
    return { ok: false, text: [...notes, `error: ${messageOf(error)}`].join('\n') };
  } finally {
    for (const opened of browsers) await opened.close().catch(() => {});
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
