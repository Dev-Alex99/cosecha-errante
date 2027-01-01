import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CHILI_CONE,
  Crop,
  Deed,
  Phase,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type PlayerView,
  type Snapshot,
} from '@ce/shared';
import { lengthOf, timelineOf } from '../src/art/timeline.ts';
import { OneShots } from '../src/render/one-shots.ts';
import { Fx } from '../src/render/fx.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { Lights } from '../src/render/lights.ts';
import { createDeed, type FrameData } from '../src/render/moment.ts';
import { CLIMBS, PLAYER_CARDS, bearingOf, deedCard } from '../src/entities/player.ts';
import type { BiomeCard } from '../src/entities/biomes/biome.ts';
import { INK_TINT } from '../src/render/figure.ts';
import { Newcomers } from '../src/render/newcomers.ts';
import { Players, viewOf } from '../src/render/players.ts';
import { packedClips } from './packed.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));

let scene: Scene;
let players: Players;
/** Of the floor there. */
let bright = false;
const lit: unknown[] = [];
const puffs: unknown[] = [];
beforeEach(() => {
  lit.length = puffs.length = 0;
  const lights = { dark: 0, add: (...light: unknown[]) => void lit.push(light) };
  const fx = { puff: (...puff: unknown[]) => void puffs.push(puff) };
  const assets = { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name) };
  scene = { assets, layers: new Layers(), lights, fx, time: 5, frame: 1 } as unknown as Scene;
  bright = false;
  players = new Players(scene, { cardAt: () => ({ bright }) as BiomeCard });
});

/** In the room, before it, they are still coming: see newcomers.ts. */
const started = (): World => Object.assign(new World(1), { phase: Phase.Playing });

interface Drawn {
  /** The clip that is seen in that layer, and the frame. */
  body?: string;
  legs?: string;
  hurt?: string;
  flip: number;
  mark?: number;
}
type Layer = 'body' | 'legs' | 'glow' | 'mark';
const frameOf = (texture: Texture, layer: Layer): string | undefined => {
  for (const [name, { layers }] of clips) {
    const at = (layers[layer] ?? []).findIndex((frame) => frame?.texture === texture);
    if (at >= 0) return `${name.replace('player.', '')} ${at}`;
  }
  return undefined;
};

/** What is seen of the first player while they do that and the client predicts it or not. */
function drawn(
  change: Partial<PlayerView>,
  { mine, mate, ...at }: Partial<FrameData> & { mate?: Partial<PlayerView> } = {},
): Drawn {
  const w = started();
  for (const id of mate ? [0, 1] : [0]) w.addPlayer(id);
  const s = decodeSnapshot(encodeSnapshot(w));
  Object.assign(s.players[0], change);
  if (mate) Object.assign(s.players[1], { x: 5, y: 0, ...mate });
  const own = { moving: false, dashT: 0, deed: createDeed(), ...mine };
  scene.frame++;
  players.draw({ a: s, b: s, t: 1, me: 0, x: 0, y: 0, aim: 0, ...at, mine: own } as unknown as FrameData);
  const seen = scene.layers.bodies.children.filter(({ visible, x }) => visible && x === (at.x ?? 0));
  const find = (layer: Layer): string | undefined =>
    seen.map((sprite) => frameOf((sprite as Sprite).texture, layer)).find((name) => name);
  const marks = clips.get('player.mark')!.layers.body!;
  return {
    body: find('body'),
    legs: find('legs'),
    hurt: find('glow'),
    flip: seen[0]?.scale.x,
    mark: marks.findIndex((frame) => seen.some((sprite) => (sprite as Sprite).texture === frame!.texture)),
  };
}
const doing = (deed: Deed, age: number, moving = false) => ({
  mine: { moving, dashT: 0, deed: { deed, crop: Crop.Corn, age, start: 0 } },
});
const nameOf = (frame?: string): string | undefined => frame?.split(' ')[0];
const QUARTER = Math.PI / 2;

describe('el cuerpo de un jugador', () => {
  it('hace el gesto mientras dura, sobre lo que esté haciendo, y luego vuelve', () => {
    const length = lengthOf(clips.get('player.plant')!.timeline);
    expect(nameOf(drawn({}).body)).toBe('rest');
    expect(drawn({}, doing(Deed.Plant, 0)).body).toBe('plant 0');
    expect(drawn({}, doing(Deed.Plant, length - 0.1)).body).toBe('plant 3');
    expect(nameOf(drawn({}, doing(Deed.Plant, length)).body)).toBe('rest');
    // The stone is already on its way.
    expect(drawn({}, doing(Deed.Fire, 0)).body).toBe('fire 0');
  });

  it('si no lo predice el cliente, hace lo que dice el servidor', () => {
    expect(drawn({ deed: Deed.Rise, deedAge: 0 }).body).toBe('rise 0');
    expect(drawn({ deed: Deed.Rise, deedAge: 0 }, doing(Deed.Water, 4)).body).toBe('water 1');
  });

  it('las piernas siguen andando mientras las manos hacen otra cosa', () => {
    const step = drawn({}, doing(Deed.None, 0, true));
    expect([step.body, step.legs]).toEqual([step.body, step.body]);
    expect(nameOf(step.body)).toBe('walk');
    const firing = drawn({}, doing(Deed.Fire, 1, true));
    expect(firing).toMatchObject({ body: 'fire 0', legs: step.legs });
    expect(nameOf(drawn({}, doing(Deed.Fire, 1)).legs)).toBe('fire');
  });

  it('se le ve de lado, de frente o de espaldas según adonde apunte', () => {
    expect(nameOf(drawn({}, { aim: 0 }).body)).toBe('rest');
    expect(nameOf(drawn({}, { aim: QUARTER }).body)).toBe('restFront');
    expect(nameOf(drawn({}, { aim: -QUARTER }).body)).toBe('restBack');
    expect(nameOf(drawn({}, { aim: -QUARTER, ...doing(Deed.Fire, 0) }).body)).toBe('fireBack');
    expect(drawn({}, { aim: 0 }).flip).toBe(1);
    expect(drawn({}, { aim: Math.PI }).flip).toBe(-1);
  });

  it('casi en el límite entre dos vistas no salta de una a otra', () => {
    const at = 0.55;
    const down = Math.sqrt(1 - at * at);
    expect(viewOf(at, down, 'side')).toBe('side');
    expect(viewOf(at, down, 'front')).toBe('front');
    expect(viewOf(at, -down, 'back')).toBe('back');
    expect(viewOf(1, 0, 'front')).toBe('side');
    expect(viewOf(0, 1, 'side')).toBe('front');
  });

  it('al esquivar mira adonde va, aunque apunte a otro lado', () => {
    const dash = { mine: { moving: true, dashT: 4, deed: createDeed() }, aim: Math.PI };
    drawn({}, { aim: Math.PI });
    expect(drawn({}, { ...dash, x: 6 })).toMatchObject({ flip: 1 });
    expect(nameOf(drawn({}, { ...dash, x: 12 }).body)).toBe('dash');
    expect(nameOf(drawn({}, { ...dash, x: 12, y: -6 }).body)).toBe('dashBack');
    expect(drawn({}, { aim: Math.PI, x: 12 }).flip).toBe(-1);
  });

  it('en el suelo solo se le ve caer, y al esquivar, esquivar', () => {
    expect(nameOf(drawn({ downed: true }, doing(Deed.Plant, 3)).body)).toBe('down');
    expect(nameOf(drawn({}, doing(Deed.Fall, 3)).body)).toBe('rest');
    expect(drawn({ downed: true, deed: Deed.Fall, deedAge: 0 }).body).toBe('fall 0');
    expect(nameOf(drawn({}, { mine: { ...doing(Deed.Plant, 3).mine, dashT: 4 } }).body)).toBe('dash');
    // Whoever is on the ground may still press the keys.
    expect(nameOf(drawn({ downed: true }, doing(Deed.None, 0, true)).body)).toBe('down');
  });

  it('ayuda al que está en el suelo a su lado, si sigue conectado', () => {
    expect(nameOf(drawn({}, { mate: {} }).body)).toBe('rest');
    expect(nameOf(drawn({}, { mate: { downed: true } }).body)).toBe('help');
    expect(nameOf(drawn({}, { mate: { downed: true, absent: true } }).body)).toBe('rest');
  });

  it('empieza desde el principio lo que se pone a hacer', () => {
    scene.time = 1;
    drawn({}, { mine: { moving: true, dashT: 6, deed: createDeed() } });
    scene.time = 1.1;
    expect(drawn({}, { mine: { moving: true, dashT: 3, deed: createDeed() } }).body).toBe('dash 2');
    scene.time = 2;
    drawn({});
    scene.time = 3;
    expect(drawn({}, { mine: { moving: true, dashT: 6, deed: createDeed() } }).body).toBe('dash 0');
  });

  it('el golpe que recibe se ve encima, una vez', () => {
    expect(drawn({}).hurt).toBeUndefined();
    players.struck(0);
    expect(drawn({}, doing(Deed.Water, 0))).toMatchObject({ hurt: 'hurt 0', body: 'water 0' });
    scene.time += 1;
    expect(drawn({}).hurt).toBeUndefined();
  });

  it('cuando cae, no se le ve en el suelo hasta que la pantalla llega a ese momento', () => {
    const w = started();
    w.addPlayer(0);
    const a = decodeSnapshot(encodeSnapshot(w));
    const b = decodeSnapshot(encodeSnapshot(w));
    a.tick = 0;
    b.tick = 2;
    Object.assign(b.players[0], { downed: true, deed: Deed.Fall, deedAge: 0 });
    expect(drawn({}, { a, b, t: 0.5 }).body).toMatch(/^rest /);
    expect(drawn({}, { a, b, t: 1 }).body).toBe('fall 0');
  });

  it('se ve cómo está: su vida, si no se le puede dar, si se ha ido y cuánto falta para levantarlo', () => {
    const look = (change: Partial<PlayerView>, mine: Partial<FrameData['mine']> = {}) => {
      lit.length = puffs.length = 0;
      drawn(change, { mine: { ...doing(Deed.None, 0).mine, ...mine } });
      const [body] = scene.layers.bodies.children.filter(({ visible }) => visible);
      const [bar] = scene.layers.fx.children;
      const [circle] = scene.layers.marks.children.filter(({ visible }) => visible) as Sprite[];
      return { alpha: body.alpha, bar: bar.visible && bar.scale.x, ring: circle.scale.x, tint: circle.tint };
    };
    const [{ color }] = PLAYER_CARDS;
    // An instant when whoever blinks is not seen.
    scene.time = 0.02;
    expect(look({})).toEqual({ alpha: 1, bar: false, ring: 1, tint: color });
    expect(lit).toHaveLength(1);
    expect(look({ hp: 50 }).bar).toBe(2);
    expect(look({ invuln: true }).alpha).toBe(0.45);
    expect(look({ invuln: true }, { dashT: 4 }).alpha).toBe(1);
    expect(look({ invuln: true, downed: true }).alpha).toBe(1);
    expect(look({ absent: true }).alpha).toBe(0.35);
    const down = look({ downed: true, hp: 0 });
    expect(down).toMatchObject({ bar: false, tint: 0xffffff });
    expect(look({ downed: true, revive: 0.5 }).ring).toBeGreaterThan(down.ring);
    scene.time = 0.1;
    expect(look({ invuln: true }).alpha).toBe(1);
    expect(puffs).toEqual([]);
    for (let i = 0; i < 4; i++) drawn({}, { mine: { ...doing(Deed.None, 0, true).mine, dashT: 4 } });
    expect(puffs).toHaveLength(2);
  });

  it('a quien ha caído no lo tapa nadie, y su contorno se ve también de noche y sobre cualquier suelo', () => {
    (scene.lights as { dark: number }).dark = 1;
    const inks = (): number =>
      scene.layers.bodies.children.filter((one) => one.visible && (one as Sprite).tint === INK_TINT).length;
    const lowest = (): number => {
      const standing = scene.layers.crowd.all.filter(({ sprite }) => sprite.visible);
      return standing.reduce((low, one) => (one.depth > low.depth ? one : low)).sprite.x;
    };
    // Somebody else is further down.
    const mate = { x: 5, y: 60 };
    drawn({}, { x: 90, mate });
    expect([lowest(), inks()]).toEqual([5, 0]);
    drawn({ downed: true }, { x: 90, mate });
    expect([lowest(), inks()]).toEqual([90, 4]);
    // On their feet again, they stand where they are.
    drawn({}, { x: 90, mate });
    expect([lowest(), inks()]).toEqual([5, 0]);
  });

  it('la flecha está delante de quien juega, y no sale si está en el suelo', () => {
    const [, arrow] = scene.layers.shots.children;
    drawn({}, { x: 10, y: 20, aim: 0 });
    const [ahead, height] = [arrow.x - 10, arrow.y - 20];
    expect(ahead).toBeGreaterThan(15);
    drawn({}, { x: 10, y: 20, aim: QUARTER });
    expect(arrow.x).toBeCloseTo(10);
    expect(arrow.y).toBeCloseTo(20 + height + ahead);
    expect(arrow).toMatchObject({ visible: true, rotation: QUARTER });
    drawn({ downed: true });
    expect(arrow.visible).toBe(false);
  });

  it('cada uno lleva su forma en el sombrero y en el suelo', () => {
    expect(drawn({}).mark).toBe(0);
    const w = started();
    for (const id of [0, 1, 2, 3]) w.addPlayer(id);
    const s = decodeSnapshot(encodeSnapshot(w));
    scene.frame++;
    const mine = { moving: false, dashT: 0, deed: createDeed() };
    players.draw({ a: s, b: s, t: 1, me: 0, x: 0, y: 0, aim: 0, mine } as unknown as FrameData);
    const shown = (name: string, layer: 'body' | 'ground', where: { children: object[] }): number[] =>
      clips
        .get(name)!
        .layers[layer]!.map(
          (frame) => where.children.filter((one) => (one as Sprite).texture === frame!.texture).length,
        );
    expect(shown('player.mark', 'body', scene.layers.bodies)).toEqual([1, 1, 1, 1]);
    expect(shown('player.ring', 'ground', scene.layers.marks)).toEqual([1, 1, 1, 1]);
  });
});

it('sobre un suelo tan claro como su ropa lleva una línea de tinta alrededor, y al salir de él no', () => {
  const ink = (): [number, number][] =>
    scene.layers.bodies.children
      .filter(({ visible, tint }) => visible && tint === INK_TINT)
      .map(({ x, y }): [number, number] => [x, y]);
  const rings = (): number[] =>
    scene.layers.marks.children.filter(({ visible }) => visible).map(({ tint }) => Number(tint));
  drawn({});
  const { color } = PLAYER_CARDS[0];
  expect([ink(), rings()]).toEqual([[], [color]]);
  bright = true;
  drawn({});
  const feet = scene.layers.bodies.children.find(({ visible, tint }) => visible && tint === color)!;
  const at = ({ x, y }: { x: number; y: number }, dx: number, dy: number) => [x + dx, y + dy];
  expect(ink()).toEqual([at(feet, 1, 0), at(feet, -1, 0), at(feet, 0, 1), at(feet, 0, -1)]);
  expect(rings()).toEqual([INK_TINT, color]);
  // Behind all of what is drawn of them.
  scene.layers.crowd.sort();
  const order = scene.layers.bodies.children.filter(({ visible }) => visible).map(({ tint }) => tint === INK_TINT);
  expect(order.slice(0, 4)).toEqual([true, true, true, true]);
  const arrows = (): boolean[] => scene.layers.shots.children.map(({ visible }) => visible);
  expect(arrows()).toEqual([true, true]);
  Object.assign(scene.lights, { dark: 0.75 });
  drawn({});
  const lines = [
    ...scene.layers.bodies.children,
    ...scene.layers.marks.children,
    ...scene.layers.shots.children,
  ].filter(({ visible, tint }) => visible && tint === INK_TINT);
  expect(lines.map(({ alpha }) => alpha)).toEqual(Array(6).fill(0.25));
  for (const change of [() => Object.assign(scene.lights, { dark: 1 }), () => (bright = false)]) {
    Object.assign(scene.lights, { dark: 0 });
    change();
    drawn({});
    expect([ink(), rings(), arrows()]).toEqual([[], [color], [false, true]]);
  }
});

it('lo que el servidor no hizo se quita, y lo demás se queda', () => {
  const lit: unknown[][] = [];
  const undone: number[] = [];
  const lights = {
    flash: (...flash: unknown[]) => void lit.push(flash),
    undo: (seq: number) => void undone.push(seq),
  } as unknown as Lights;
  const { fx: layer } = scene.layers;
  const fx = new Fx(scene.assets, layer, lights);
  fx.puff(0, 0, 0xffffff, 3, 1);
  fx.guess = 7;
  fx.puff(0, 0, 0xffffff, 4, 1);
  fx.flash(0, 0, {} as never);
  fx.guess = 0;
  const visible = (): number => layer.children.filter((s) => s.visible).length;
  fx.step(0);
  expect(visible()).toBe(7);
  expect(lit[0].at(-1)).toBe(7);
  fx.undo(7);
  fx.step(0);
  expect(visible()).toBe(3);
  expect(undone).toEqual([7]);
  // Another game: nothing of this one goes on.
  fx.undo();
  fx.step(0);
  expect(visible()).toBe(0);
});

it('lo que salta de un dibujo va a puntos enteros, y no comparte sprites con las chispas y las cifras', () => {
  const { fx: layer } = scene.layers;
  const textures = new Map([
    ['corn.lie', new Texture()],
    ['corn.last', new Texture()],
    ['px', new Texture()],
  ]);
  const assets = { ...scene.assets, sprite: (name: string) => textures.get(name)! };
  const fx = new Fx(assets, layer, {} as Lights);
  const crisp = (): boolean[] => layer.children.map((s) => (s as Sprite).roundPixels);
  fx.add('corn.lie', 0, 0, { life: 1 });
  fx.add('px', 0, 0, { life: 1 });
  expect(crisp()).toEqual([true, false]);
  fx.step(2);
  // Each one takes again the one that was its own.
  fx.add('px', 1, 0, { life: 1 });
  fx.add('corn.last', 2, 0, { life: 1 });
  expect(layer.children.map((s) => s.x)).toEqual([2, 1]);
  expect((layer.children[0] as Sprite).texture).toBe(textures.get('corn.last'));
  expect(crisp()).toEqual([true, false]);
});

it('lo que salta se desvanece, salvo lo que se queda donde cae', () => {
  const { fx: layer } = scene.layers;
  const fx = new Fx({ ...scene.assets, sprite: () => Texture.EMPTY }, layer, {} as Lights);
  const had = layer.children.length;
  fx.add('px', 0, 0, { life: 1 });
  fx.add('px', 0, 0, { life: 1, whole: true });
  fx.step(0.9);
  const [fades, stays] = layer.children.slice(had).map(({ alpha }) => alpha);
  expect(fades).toBeCloseTo(0.2);
  expect(stays).toBe(1);
  fx.step(0.2);
  expect(layer.children.slice(had).some(({ visible }) => visible)).toBe(false);
});

it('lo que se dibuja entero en un sitio también se quita si no pasó', () => {
  const art = {
    timeline: timelineOf({ ticks: [30], loop: false, impact: null }),
    layers: { body: [{ texture: Texture.EMPTY, ax: 0, ay: 0 }] },
    height: 1,
  };
  const oneShots = new OneShots(scene);
  oneShots.add(art, 0, 0);
  oneShots.add(art, 5, 0, { guess: 7 });
  const visible = (): number[] => scene.layers.bodies.children.filter((s) => s.visible).map((s) => s.x);
  oneShots.draw();
  expect(visible()).toEqual([0, 5]);
  oneShots.undo(7);
  oneShots.draw();
  expect(visible()).toEqual([0]);
  oneShots.undo();
  oneShots.draw();
  expect(visible()).toEqual([]);
});

it('la llamarada llena el cono que quema, sin salirse, y va de cerca a lejos', () => {
  const spots = deedCard(Deed.Use, Crop.Chili)!.spots!;
  /** From the player, how far that point is from the middle of the nearest tongue. */
  const gap = (far: number, turn: number): number =>
    Math.min(
      ...spots.map((s) =>
        Math.hypot(
          far * Math.cos(turn) - s.ahead * Math.cos(s.turn),
          far * Math.sin(turn) - s.ahead * Math.sin(s.turn),
        ),
      ),
    );
  const { range, halfAngle } = CHILI_CONE;
  for (const far of [0.3, 0.5, 0.7, 0.9])
    for (const turn of [-1, -0.5, 0, 0.5, 1]) expect(gap(far * range, turn * halfAngle)).toBeLessThan(16);
  expect(spots.every(({ ahead, turn }) => ahead < range && Math.abs(turn) < halfAngle)).toBe(true);
  const near = spots.filter(({ ahead }) => ahead < range / 2),
    away = spots.filter(({ ahead }) => ahead >= range / 2);
  expect(Math.max(...near.map(({ after }) => after))).toBeLessThan(Math.max(...away.map(({ after }) => after)));
});

it('cada gesto dibujado cabe en lo que tarda en poder repetirse', () => {
  const ticks = (name: string): number => lengthOf(clips.get(name)!.timeline);
  expect(ticks('player.fire')).toBeLessThanOrEqual(8);
  for (const crop of Object.values(Crop)) {
    const { gesture } = deedCard(Deed.Use, crop)!;
    expect(ticks(gesture!.clip)).toBeLessThanOrEqual(15);
  }
});

it('cada uno se dibuja en su sitio: este jugador donde se predice, y los demás entre dos noticias', () => {
  const w = started();
  for (const id of [0, 1]) w.addPlayer(id);
  const at = (x: number): Snapshot => {
    for (const p of w.players.values()) p.mover.x = x;
    return decodeSnapshot(encodeSnapshot(w));
  };
  const mine = { moving: false, dashT: 0, deed: createDeed() };
  players.draw({ a: at(0), b: at(40), t: 0.25, me: 0, x: 100, y: 0, aim: 0, mine } as unknown as FrameData);
  const places = scene.layers.bodies.children.filter((s) => s.visible).map(({ x }) => x);
  expect([...new Set(places)].toSorted((one, other) => other - one)).toEqual([100, 10]);
});

it('en la sala, quien entra viene andando desde el cuello, sin flecha, y para quien pide calma ya está en su sitio', () => {
  const w = new World(1);
  w.addPlayer(0);
  const s = decodeSnapshot(encodeSnapshot(w));
  const mine = { moving: false, dashT: 0, deed: createDeed() };
  const draw = (time: number): { x: number[]; body?: string; flip?: number } => {
    scene.time = time;
    scene.frame++;
    players.draw({ a: s, b: s, t: 1, me: 0, x: 20, y: 0, aim: 0, mine } as unknown as FrameData);
    const seen = scene.layers.bodies.children.filter(({ visible }) => visible) as Sprite[];
    return {
      x: [...new Set(seen.map(({ x }) => x))],
      body: seen.map(({ texture }) => nameOf(frameOf(texture, 'body'))).find((name) => name),
      flip: Math.sign(seen[0].scale.x),
    };
  };
  // Until the code of that has arrived, they are there at once.
  expect(draw(4)).toMatchObject({ x: [20], body: 'rest' });
  players.newcomers = new Newcomers();
  expect(draw(5)).toEqual({ x: [CLIMBS], body: 'walk', flip: -1 });
  const [half] = draw(6).x;
  expect(half).toBeGreaterThan(20);
  expect(half).toBeLessThan(CLIMBS);
  expect(scene.layers.shots.children.some(({ visible }) => visible)).toBe(false);
  expect(draw(9)).toMatchObject({ x: [20], body: 'rest' });
  Object.assign(scene, { calm: true });
  players = new Players(scene, { cardAt: () => undefined });
  players.newcomers = new Newcomers();
  expect(draw(10).x).toContain(20);
  expect(draw(10).x).not.toContain(CLIMBS);
});

it('sin conexión, y al final de la travesía, cada uno está a lo suyo', () => {
  const body = { downed: false, absent: false, dashT: 0, moving: false };
  expect(bearingOf({ ...body, absent: true }, false, Phase.Playing)).toBe('away');
  expect([Phase.Lobby, Phase.Won, Phase.Lost].map((phase) => bearingOf(body, false, phase))).toEqual([
    'rest',
    'cheer',
    'grieve',
  ]);
});
