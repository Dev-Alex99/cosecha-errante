import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Ambience } from '../src/sound/airs.ts';
import type { Library } from '../src/sound/library.ts';
import type { Mixer } from '../src/sound/mixer.ts';
import { Player, type Heard } from '../src/sound/player.ts';
import type { Pressed } from '../src/sound/pressed.ts';
import type { Loop, Sound } from '../src/sound/sounds.ts';
import type { Reel } from '../src/sound/tape.ts';

interface Named {
  name: string;
}
const reel = (name: string): Reel => ({ name }) as unknown as Reel;

/** What the mixer was told, in order. */
const told: string[] = [];
const mixer = {
  start: ({ pan }: { pan: number }) => void told.push(`start ${pan}`),
  stop: () => void told.push('stop'),
  addLoop: ({ name }: Named) => void told.push(`loop ${name}`),
  setScene: (scene: string) => void told.push(`scene ${scene}`),
  setVolume: (which: string, value: number) => void told.push(`${which} ${value}`),
  surround: (air: Named | null) => void told.push(`air ${air?.name}`),
  hush: (hushed: boolean) => void told.push(`hush ${hushed}`),
  mute: (muted: boolean) => void told.push(`mute ${muted}`),
} as unknown as Mixer;

const SOUND: Sound = {
  pack: 'start',
  takes: [[0, 1]],
  group: 'effects',
  gain: 0,
  priority: 4,
  voices: 9,
  pitch: 0,
  gap: 0,
  distance: { full: 60, half: 130 },
  ducks: null,
};
const LOOP: Loop = { group: 'music', gain: 0, scenes: ['day'], seconds: 1, beat: 0, parts: { webm: [], m4a: [] } };
class Context {
  static last: Context | null = null;
  state = 'suspended';
  /** Whether the browser lets it sound. */
  static allowed = true;
  constructor() {
    Context.last = this;
  }
  resume(): Promise<void> {
    if (!Context.allowed) return Promise.reject(new Error('not yet'));
    this.state = 'running';
    return Promise.resolve();
  }
  suspend(): Promise<void> {
    this.state = 'suspended';
    return Promise.resolve();
  }
}

let library: { sounds: Record<string, Sound>; loops: Record<string, Loop> } & Pick<
  Library,
  'buffers' | 'reels' | 'soundOf' | 'onArrive'
>;
let player: Player;
/** Opens the page. */
function open(): void {
  player = new Player(library as unknown as Library, () => mixer);
  player.onHeard = (one) => void heard.push(one);
}
let page: EventTarget;
let doc: EventTarget & { hidden: boolean };
let stored: Map<string, string>;
let heard: Heard[];
const gesture = (type = 'pointerdown'): void => void page.dispatchEvent(new Event(type));
const hide = (hidden: boolean): void => {
  doc.hidden = hidden;
  doc.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  told.length = 0;
  page = new EventTarget();
  doc = Object.assign(new EventTarget(), { hidden: false });
  stored = new Map();
  heard = [];
  Context.last = null;
  Context.allowed = true;
  library = {
    sounds: { hit: SOUND, warn: SOUND, night: { ...SOUND, pack: 'night' } },
    loops: { calm: LOOP, combat: LOOP },
    buffers: new Map([['start', {} as Pressed]]),
    reels: new Map([['calm', reel('calm')]]),
    soundOf: (name) => library.sounds[name],
    onArrive() {},
  };
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('document', doc);
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
  });
});

describe('el permiso del navegador', () => {
  it('no pide sonar hasta el primer gesto, y lo de antes no se oye después', () => {
    open();
    player.play('hit', {});
    expect([Context.last, heard, told]).toEqual([null, [], []]);
    gesture();
    player.play('hit', {});
    expect(heard).toHaveLength(1);
    expect(told).toContain('start 0');
  });

  it.each(['pointerdown', 'pointerup', 'click', 'keydown'])('vale con %s', (type) => {
    open();
    gesture(type);
    expect(Context.last?.state).toBe('running');
  });

  it('si aún no lo da, nada se acumula y lo intenta con cada gesto', () => {
    open();
    Context.allowed = false;
    gesture();
    player.play('hit', {});
    expect(told.filter((one) => one.startsWith('start'))).toEqual([]);
    // The game has said it all the same: `pnpm ver` writes it down.
    expect(heard).toHaveLength(1);
    Context.allowed = true;
    const first = Context.last;
    gesture('pointerup');
    expect(Context.last).toBe(first);
    expect(first?.state).toBe('running');
  });

  it('calla con la pestaña oculta y vuelve con ella', () => {
    open();
    hide(true);
    hide(false);
    expect(Context.last).toBeNull();
    gesture();
    hide(true);
    expect(Context.last?.state).toBe('suspended');
    hide(false);
    expect(Context.last?.state).toBe('running');
  });
});

describe('lo que se oye', () => {
  beforeEach(() => {
    open();
    gesture();
    told.length = heard.length = 0;
  });

  it('desde donde está quien escucha', () => {
    player.listenFrom(100, 0);
    player.play('hit', { x: 132, y: 0 });
    player.listenFrom(100, 500);
    player.play('hit', { x: 100, y: 370 });
    const [, far] = heard;
    // Half as loud 130 units beyond the first 60.
    expect(far.what === 'voice' && far.voice.gain).toBeCloseTo(1 / (1 + 70 / 130));
    player.play('hit', {});
    expect(told).toEqual(['start 0.1', 'start 0', 'start 0']);
    player.play('hit', { late: 0.25 });
    expect(heard.at(-1)).toMatchObject({ voice: { from: 0.25 } });
  });

  it('dice por qué algo no se oye: sin hacer, sin cargar o repetido; lo que calla a propósito, nada', () => {
    library.sounds.hit = { ...SOUND, gap: 1e6 };
    for (const cue of ['victory', 'night', 'silent', 'missing', 'hit', 'hit'] as const) player.play(cue, {});
    expect(heard.map((one) => (one.what === 'refused' ? `${one.name} ${one.why}` : one.what))).toEqual([
      'victory unmade',
      'night loading',
      'voice',
      'hit gap',
    ]);
    expect(told).toEqual(['start 0']);
  });

  it('lo que no está listo cuando pasa no suena tarde, cuando llega: suena lo siguiente', () => {
    library.sounds.queenClimb = { ...SOUND, pack: 'boss' };
    player.play('queenClimb', {});
    expect(told).toEqual([]);
    library.buffers.set('boss', library.buffers.get('start')!);
    library.onArrive('boss');
    expect(told).toEqual([]);
    player.play('queenClimb', {});
    expect(told).toEqual(['start 0']);
  });

  it('con la partida detenida calla lo suyo, y lo de la interfaz se sigue oyendo', () => {
    library.sounds.accept = { ...SOUND, group: 'interface' };
    player.play('accept', {});
    player.play('hit', {});
    player.play('hit', { maker: 3 });
    player.hush(true);
    expect(told.slice(3)).toEqual(['stop', 'stop', 'hush true']);
    player.play('accept', {});
    // Asking twice changes nothing, and what is tried on meanwhile ends by itself.
    player.play('hit', {});
    player.hush(true);
    player.hush(false);
    expect(told.slice(6)).toEqual(['start 0', 'start 0', 'hush false']);
    // Whoever made it can start again.
    player.play('hit', { maker: 3 });
    expect(told).toHaveLength(10);
  });

  it('si el primer gesto llega con la partida detenida, nada suena hasta que siga', () => {
    open();
    player.hush(true);
    told.length = 0;
    gesture();
    expect(told.filter((one) => one.startsWith('hush'))).toEqual(['hush true']);
  });

  it('corta lo de quien ya no está y lo que hace sitio a algo más importante', () => {
    player.play('hit', { maker: 3 });
    player.silence(4);
    expect(told).toEqual(['start 0']);
    player.silence(3);
    expect(told).toEqual(['start 0', 'stop']);
    library.sounds.hit = { ...SOUND, voices: 1 };
    player.play('hit', {});
    player.play('hit', { aimed: true });
    expect(told.slice(2)).toEqual(['start 0', 'stop', 'start 0']);
    expect(heard.filter(({ what }) => what === 'stop')).toHaveLength(2);
  });

  it('la música cambia solo cuando cambia la escena, y silenciar es un interruptor', () => {
    for (const scene of ['day', 'day', 'night'] as const) player.setScene(scene);
    expect(told).toEqual(['scene day', 'scene night']);
    expect(heard).toEqual([
      { what: 'scene', scene: 'day' },
      { what: 'scene', scene: 'night' },
    ]);
    expect([player.toggleMute(), player.toggleMute()]).toEqual([true, false]);
    expect(told.slice(2)).toEqual(['mute true', 'mute false']);
  });

  it('lo que se oye en el bioma cambia solo cuando se está en otro, y al primer gesto ya es el suyo', () => {
    const [leaves, wind] = (['leaves', 'wind'] as const).map((name): Ambience => ({
      name,
      buffer: {} as AudioBuffer,
      gain: 0,
      meadow: true,
    }));
    open();
    player.surround(leaves);
    gesture();
    told.length = 0;
    player.surround(leaves);
    player.surround(wind);
    player.surround(null);
    expect(told).toEqual(['air wind', 'air undefined']);
    expect(heard.filter(({ what }) => what === 'air')).toEqual(
      ['leaves', 'wind', null].map((air) => ({ what: 'air', air })),
    );
    open();
    player.surround(leaves);
    told.length = 0;
    gesture();
    expect(told).toContain('air leaves');
  });
  it('cada bucle entra cuando llega su archivo', () => {
    library.reels.set('combat', reel('combat'));
    library.onArrive('combat');
    library.onArrive('night');
    expect(told).toEqual(['loop combat']);
  });
});

it('lo que ya había al primer gesto suena entonces, con su volumen, su escena y silenciado si lo estaba', () => {
  stored.set('ce:volumes', '{"music":0.4}');
  open();
  library.onArrive('calm');
  player.setScene('night');
  player.toggleMute();
  expect(told).toEqual([]);
  gesture();
  expect(told).toEqual(['music 0.4', 'effects 1', 'interface 1', 'mute true', 'loop calm', 'scene night']);
});

describe('el volumen', () => {
  it('se recuerda, y se nota al momento', () => {
    open();
    gesture();
    player.setVolume('music', 0.25);
    expect(told.at(-1)).toBe('music 0.25');
    expect(player.volumeOf('music')).toBe(0.25);
    expect(JSON.parse(stored.get('ce:volumes')!)).toEqual({ music: 0.25, effects: 1, interface: 1 });
  });

  it.each([
    ['null', 1],
    ['roto', 1],
    ['{"music":7}', 1],
    ['{"music":-1}', 1],
    ['{"music":"0.5"}', 1],
    ['{"music":0}', 0],
  ])('guardado como %s, vale %d', (text, music) => {
    stored.set('ce:volumes', text);
    open();
    expect(player.volumeOf('music')).toBe(music);
  });

  it('solo se ofrecen los que cambian algo', () => {
    open();
    expect(player.usedVolumes()).toEqual(['music', 'effects']);
    Object.assign(library, { loops: {}, sounds: { heart: { ...SOUND, group: 'warnings' } } });
    expect(player.usedVolumes()).toEqual(['effects']);
    Object.assign(library, { loops: { meadow: { ...LOOP, group: 'ambience' } }, sounds: {} });
    expect(player.usedVolumes()).toEqual(['effects']);
    Object.assign(library, { loops: {}, sounds: { accept: { ...SOUND, group: 'interface' } } });
    expect(player.usedVolumes()).toEqual(['interface']);
  });
});

it('lo que se pide más agudo suena más agudo', () => {
  open();
  gesture();
  player.play('hit', {});
  player.play('hit', { up: 12 });
  const [low, high] = heard.flatMap((one) => (one.what === 'voice' ? one.voice.rate : []));
  expect(high / low).toBeCloseTo(2);
});
