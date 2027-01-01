import type { ClipArt } from '../../packages/client/src/art/atlas.ts';
import type { Ambience } from '../../packages/client/src/sound/airs.ts';
import type { Heard } from '../../packages/client/src/sound/player.ts';
import type { SoundHook } from '../sonidos/page.ts';

/** What Pixi draws, as far as it is looked at from here. */
export interface Drawable {
  texture?: { source: unknown };
  roundPixels?: boolean;
  children: Drawable[];
}

/** How long it waits before it asks again for a file. */
interface Rests {
  rests: readonly number[];
}

/** What main.ts exposes in every build except the production one. */
interface Hook {
  view: {
    screenToWorld(x: number, y: number): { x: number; y: number };
    app: {
      renderer: {
        gl?: WebGLRenderingContext;
        texture: { initSource(source: unknown): unknown };
        resetState(): void;
      };
      stage: Drawable;
    };
    /** What flies, which the version to compare with may not have. */
    scenery: { crosses: boolean };
    layers: { air?: { visible: boolean } };
    /** As `layers.air`. */
    later?: Rests & Record<'load' | 'want', () => Promise<unknown>> & { everything?(): Promise<unknown> };
    /** As `later`. */
    countries?: {
      get(biome: number): unknown;
      later: Rests;
      breathe: () => Promise<void>;
      want(biome: number, next?: readonly number[]): void;
      load(): Promise<void>;
      /** As `later`. What each one that is here has in the graphics card. */
      seen?: readonly { id: number; drawings: { uid: number }; painted: readonly { uid: number }[] }[];
      /** As `later`. */
      airs?(): Iterable<Ambience>;
    };
    assets: { clip(name: string): ClipArt };
  };
  /** Null until it arrives. The rest of the game only finds this here when all has. */
  sound: SoundHook;
  /** The code that arrives apart. As `layers.air`. */
  parts?: unknown[];
  game: {
    stats: { speed: number };
    latest: {
      tick: number;
      phase: number;
      stock: number[];
      players: { x: number; y: number }[];
      enemies: Map<number, { x: number; y: number }>;
    } | null;
  } | null;
}

/** What a burst keeps in the centre: the player, a point of the world, or an enemy and where it was at the start. */
export type Subject = 'player' | { x: number; y: number; enemy?: number };

/**
 * Whether a frame reaches the graphics card. The game always works out all of it and asks for the same, but what nobody
 * will look at need not be painted.
 */
export type Paint = 'all' | 'none';

interface Bench {
  frame(ms: number, messages: number, paint: Paint): Promise<Reply>;
  /** Times the game asked the graphics card to draw something in the last frame, whether or not it was painted. */
  draws: number;
  /** Keeps the pointer on a point of the world, wherever the camera goes. */
  look(x: number, y: number): void;
  /** Where the subject of a burst is on the screen. An enemy that is gone stays where it was last seen. */
  locate(subject: Subject): { x: number; y: number };
  /** The point of the world where the pointer is. */
  target(): { x: number; y: number };
  /** Waits until the browser has shown the last frame. */
  shown(): Promise<void>;
  /** Called right after the game draws a frame. `pnpm medir` puts its meter here. */
  drawn: (cpu: number) => void;
  reseed(): void;
}

export interface Reply {
  /** Messages the page has sent since it opened. */
  sent: number;
  /** Last tick the client knows, or -1. */
  tick: number;
  phase: number;
  /** What was heard, or could not be, since the last reply. */
  heard: Heard[];
  /** Milliseconds of real time the game has worked since the last reply. */
  cpu: number;
}

declare global {
  interface Window {
    __ce?: Hook;
    __ver: Bench;
  }
}

/**
 * Takes over time, randomness and the count of messages in the page, before the game loads. The page then only moves
 * when `frame` is called, so a slow screenshot does not skip anything and the same command gives the same pictures.
 *
 * It travels to the browser as source text: it cannot use anything from outside its own body.
 */
export function installBench(): void {
  const realTimeout = window.setTimeout.bind(window);
  const realFrame = window.requestAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  const epoch = Date.now();
  let now = 0,
    nextId = 1,
    sent = 0,
    received = 0,
    random = 7,
    cpu = 0;
  let wake = (): void => {};
  let target = { x: 200, y: 0 };
  let lastSeen: { x: number; y: number; enemy?: number } = { x: 0, y: 0 };
  let heard: Heard[] = [];
  let hook: Hook | undefined;
  let callbacks = new Map<number, FrameRequestCallback>();
  let paint: Paint = 'all';
  /** Where the game is drawing: a texture, or the screen if null. */
  let surface: WebGLFramebuffer | null = null;
  /** Textures that were drawn in a frame that was not painted, and not again since. */
  const unpainted = new Set<WebGLFramebuffer>();
  /** Which texture each of them is, and those that this frame has asked for. */
  const textures = new WeakMap<WebGLFramebuffer, WebGLTexture>();
  const looked = new Set<WebGLTexture>();
  const timers = new Map<number, { at: number; every: number | null; run: () => void }>();
  const animations = new WeakMap<Animation, number>();

  const schedule = (repeat: boolean) =>
    ((run: (...args: unknown[]) => void, ms = 0, ...args: unknown[]) => {
      const id = nextId++;
      timers.set(id, { at: now + ms, every: repeat ? Math.max(1, ms) : null, run: () => run(...args) });
      return id;
    }) as typeof window.setTimeout;
  window.setTimeout = schedule(false);
  window.setInterval = schedule(true) as typeof window.setInterval;
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(Number(id));
  window.requestAnimationFrame = (run) => {
    callbacks.set(nextId, run);
    return nextId++;
  };
  window.cancelAnimationFrame = (id) => void callbacks.delete(id);
  performance.now = () => now;
  Date.now = () => epoch + now;
  // Whoever asks when something was pressed compares it with the clock.
  Object.defineProperty(Event.prototype, 'timeStamp', { get: () => now });
  Math.random = () => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return random / 2 ** 32;
  };

  const NativeSocket = window.WebSocket;
  window.WebSocket = class extends NativeSocket {
    constructor(url: string | URL, protocols?: string | string[]) {
      super(url, protocols);
      this.addEventListener('message', () => {
        received++;
        wake();
      });
      // What the game does with a message is part of its work.
      let handler: WebSocket['onmessage'] = null;
      this.addEventListener('message', (e) => {
        const start = realNow();
        handler?.call(this, e);
        cpu += realNow() - start;
      });
      Object.defineProperty(this, 'onmessage', {
        get: () => handler,
        set(next: typeof handler) {
          handler = next;
        },
      });
    }
    override send(data: string | BufferSource | Blob): void {
      sent++;
      super.send(data);
    }
  };

  // Without a graphics card, filling in the pixels is nearly all the time of a frame.
  const gl = WebGL2RenderingContext.prototype;
  const native = <T extends unknown[]>(name: keyof WebGL2RenderingContext) =>
    Reflect.get(gl, name) as (this: WebGL2RenderingContext, ...args: T) => void;
  const bind = native<[number, WebGLFramebuffer | null]>('bindFramebuffer');
  gl.bindFramebuffer = function (where, framebuffer) {
    if (where !== this.READ_FRAMEBUFFER) surface = framebuffer;
    bind.call(this, where, framebuffer);
  };
  const forget = native<[WebGLFramebuffer | null]>('deleteFramebuffer');
  gl.deleteFramebuffer = function (framebuffer) {
    if (framebuffer) unpainted.delete(framebuffer);
    forget.call(this, framebuffer);
  };
  const attach = native<[number, number, number, WebGLTexture | null, number]>('framebufferTexture2D');
  gl.framebufferTexture2D = function (where, part, kind, texture, level) {
    if (surface && texture && part === this.COLOR_ATTACHMENT0) textures.set(surface, texture);
    attach.call(this, where, part, kind, texture, level);
  };
  const look = native<[number, WebGLTexture | null]>('bindTexture');
  gl.bindTexture = function (kind, texture) {
    if (texture) looked.add(texture);
    look.call(this, kind, texture);
  };
  /** Of one that nobody has said which texture it is, the worst is believed. */
  const isSeen = (framebuffer: WebGLFramebuffer): boolean => {
    const texture = textures.get(framebuffer);
    return texture === undefined || looked.has(texture);
  };
  const clear = native<[number]>('clear');
  gl.clear = function (mask) {
    if (paint === 'none') return;
    if (surface) unpainted.delete(surface);
    clear.call(this, mask);
  };
  for (const name of [
    'drawArrays',
    'drawElements',
    'drawArraysInstanced',
    'drawElementsInstanced',
    'drawRangeElements',
  ] as const) {
    const draw = native(name);
    Object.defineProperty(gl, name, {
      value(this: WebGL2RenderingContext, ...args: unknown[]) {
        bench.draws++;
        if (paint === 'all') draw.apply(this, args);
        else if (surface) unpainted.add(surface);
      },
    });
  }

  function runTimers(): void {
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= now).toSorted(([, a], [, b]) => a.at - b.at)[0];
      if (!due) return;
      const [id, timer] = due;
      if (timer.every === null) timers.delete(id);
      else timer.at += timer.every;
      timer.run();
    }
  }

  /**
   * CSS transitions and animations run on the browser's clock: stop them and set their time by hand. They start when they
   * are first seen at the end of a frame: what the browser has already moved them is real time, which is never the same
   * twice. Before it they only stop, because a message of the server may set them in motion before the frame that waits
   * for it or during it, and in one of every few runs they were a frame ahead.
   */
  function moveAnimations(frameEnds: boolean): void {
    for (const a of document.getAnimations()) {
      let start = animations.get(a);
      if (start === undefined) {
        start = now;
        if (frameEnds) animations.set(a, start);
        a.pause();
      }
      const end = Number(a.effect?.getComputedTiming().endTime ?? 0);
      if (now - start >= end) a.finish();
      else a.currentTime = now - start;
    }
  }

  function toScreen(p: { x: number; y: number }): { x: number; y: number } {
    const { view } = window.__ce!;
    const origin = view.screenToWorld(0, 0);
    const scale = 1 / (view.screenToWorld(1, 0).x - origin.x);
    return { x: (p.x - origin.x) * scale, y: (p.y - origin.y) * scale };
  }

  // The game sets it once, when it has loaded: the moment to start listening, before any sound.
  Object.defineProperty(window, '__ce', {
    get: () => hook,
    set(value: Hook) {
      hook = value;
      if (value.sound as SoundHook | null) value.sound.player.onHeard = (one) => void heard.push(one);
    },
  });

  const bench: Bench = {
    draws: 0,
    async frame(ms, messages, how) {
      // What a key has set in motion since the last one: while this waits, the browser would go on with it.
      moveAnimations(false);
      while (received < messages) await new Promise<void>((resolve) => (wake = resolve));
      // The game's own handler of the last message runs after the count: let it finish.
      await new Promise((resolve) => realTimeout(resolve, 0));
      now += ms;
      if (window.__ce?.game) {
        const { x, y } = toScreen(target);
        dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, button: -1 }));
      }
      paint = how;
      looked.clear();
      // The engine does not ask again for what it already has at hand: it has to forget it, to know what this frame uses.
      if (paint === 'all' && unpainted.size > 0) window.__ce?.view.app.renderer.resetState();
      bench.draws = 0;
      const start = realNow();
      runTimers();
      const run = callbacks;
      callbacks = new Map();
      for (const callback of run.values()) callback(now);
      cpu += realNow() - start;
      if (paint === 'all' && [...unpainted].some(isSeen))
        throw new Error('the picture uses a texture drawn in a frame that was not painted: paint that frame too');
      bench.drawn(cpu);
      moveAnimations(true);
      const latest = window.__ce?.game?.latest;
      const reply = { sent, tick: latest?.tick ?? -1, phase: latest?.phase ?? -1, heard, cpu };
      heard = [];
      cpu = 0;
      return reply;
    },
    look(x, y) {
      target = { x, y };
    },
    locate(subject) {
      const latest = window.__ce?.game?.latest;
      if (subject === 'player') return toScreen(latest?.players[0] ?? target);
      if (subject.enemy === undefined) return toScreen(subject);
      const { enemy } = subject;
      const now = latest?.enemies.get(enemy);
      if (now) lastSeen = { x: now.x, y: now.y, enemy };
      else if (lastSeen.enemy !== enemy) lastSeen = subject;
      return toScreen(lastSeen);
    },
    target: () => target,
    async shown() {
      for (let i = 0; i < 2; i++) await new Promise((resolve) => realFrame(resolve));
    },
    drawn() {},
    reseed() {
      random = 7;
    },
  };
  window.__ver = bench;
}

/** For pages nobody looks at: see `unwatched`. */
export function stopPainting(): void {
  // Clearing counts as well: a canvas that changes has to be put on the screen again, 60 times per second.
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'clear'] as const)
    WebGL2RenderingContext.prototype[name] = () => {};
  // While a bar slides to its new length the whole page is painted again in each frame, and in a game one always is.
  const still = new CSSStyleSheet();
  still.replaceSync('*, ::before, ::after { transition: none !important; animation: none !important }');
  document.adoptedStyleSheets.push(still);
}

/**
 * For pages nobody listens to: every sound is asked for, written, kept and played as always, but on one node that does
 * nothing and without working out its wave. The real ones, several for each blow, were a fourth of the work of a page.
 */
export function stopSynthesizing(): void {
  const param = { value: 0, setValueAtTime: () => param, exponentialRampToValueAtTime: () => param };
  const nothing = (): void => {};
  const mute = { gain: param, frequency: param, Q: param, connect: () => mute, start: nothing, stop: nothing };
  for (const name of ['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter'] as const)
    Object.defineProperty(OfflineAudioContext.prototype, name, { value: () => mute });
  OfflineAudioContext.prototype.startRendering = function () {
    return Promise.resolve(new AudioBuffer({ length: this.length, sampleRate: this.sampleRate }));
  };
}

/** The graphics driver behind the game, or null when it does not draw with WebGL. */
export function readRenderer(): string | null {
  const gl = window.__ce?.view.app.renderer.gl;
  if (!gl) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

/** Joins pictures of the same size into a labelled grid. Runs in an empty page, which saves an image library. */
export async function joinPictures(
  pictures: { png: string; label: string }[],
  columns: number,
  cell: { width: number; height: number },
): Promise<string> {
  const GAP = 4,
    LABEL = 18;
  const canvas = document.createElement('canvas');
  const rows = Math.ceil(pictures.length / columns);
  canvas.width = columns * (cell.width + GAP) + GAP;
  canvas.height = rows * (cell.height + LABEL + GAP) + GAP;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = '14px monospace';
  ctx.textBaseline = 'middle';
  for (const [i, { png, label }] of pictures.entries()) {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const x = GAP + (i % columns) * (cell.width + GAP),
      y = GAP + Math.floor(i / columns) * (cell.height + LABEL + GAP);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x + 2, y + LABEL / 2);
    ctx.drawImage(image, x, y + LABEL, cell.width, cell.height);
  }
  return canvas.toDataURL('image/png').split(',')[1];
}
