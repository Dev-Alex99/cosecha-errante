import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BOMB, ENEMIES, EnemyKind, QUEEN, Shot, type EnemyView, type PlayerView, type Snapshot } from '@ce/shared';
import type { Assets, ClipArt, Frame } from '../src/art/atlas.ts';
import { lengthen } from '../src/art/sheet.ts';
import { lengthOf, timelineOf } from '../src/art/timeline.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { createStance, fromBlow, play, stride, ticksInto, toBlow } from '../src/render/clips.ts';
import { Actors } from '../src/render/actors.ts';
import { Bosses } from '../src/render/boss.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Figure } from '../src/render/figure.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { OneShots } from '../src/render/one-shots.ts';
import { Shots } from '../src/render/shots.ts';
import { PACKED, packedClips } from './packed.ts';

const heard: unknown[][] = [];
vi.mock('../src/sound/audio.ts', () => ({ play: (...cue: unknown[]) => void heard.push(cue) }));

const FEET = 5;
const source = new TextureSource({ width: 2048, height: 2048 });
const packedArt = packedClips(source);
const images = new Map<string, Texture>();
/** Another texture for each name, so that a test can tell who is who. */
const image = (name: string): Texture => {
  const known = images.get(name) ?? new Texture({ source });
  images.set(name, known);
  return known;
};
const picture = { texture: new Texture({ source }), ax: 0.25, ay: 0.75 };
const art = (ticks: number): ClipArt => ({
  timeline: timelineOf({ ticks: [ticks], loop: false, impact: null }),
  layers: { body: [picture] },
  height: 9,
});

let scene: Scene, lit: unknown[][];
beforeEach(() => {
  lit = [];
  const lights = { add: (...light: unknown[]) => void lit.push(light) };
  scene = {
    assets: { sprite: image, clip: (name) => packedArt.get(name)! } as Partial<Assets>,
    layers: new Layers(),
    lights,
    fx: { add() {}, puff() {} },
    time: 0,
    frame: 0,
  } as unknown as Scene;
});

/** Once everything has arrived. */
const everyone = (): Enemies => {
  const enemies = new Enemies(scene);
  enemies.bosses = new Bosses(scene);
  return enemies;
};
/** How far down each body that is seen stands. */
const depths = (): number[] => scene.layers.crowd.all.filter((one) => one.sprite.visible).map((one) => one.depth);
const visible = (container: { children: unknown[] }, name?: string): Sprite[] =>
  (container.children as Sprite[]).filter((s) => s.visible && (!name || s.texture === image(name)));

describe('un enemigo', () => {
  const view = (more: Partial<EnemyView> = {}): EnemyView =>
    ({
      id: 1,
      kind: EnemyKind.Wasp,
      x: 0,
      y: 0,
      hp: 1,
      state: 'walk',
      age: 0,
      hurt: false,
      burning: false,
      ...more,
    }) as EnemyView;
  const snap = (...list: EnemyView[]): Snapshot =>
    ({ tick: 2, players: [], enemies: new Map(list.map((e) => [e.id, e])) }) as Partial<Snapshot> as Snapshot;
  const show = (enemies: Enemies, a: EnemyView[], b = a, t = 1, players: Partial<PlayerView>[] = []): void => {
    scene.frame++;
    enemies.draw({ a: { ...snap(...a), tick: 0 }, b: { ...snap(...b), players }, t } as FrameData);
  };

  it('va de un sitio al otro mirando hacia donde anda, con la sombra a sus pies', () => {
    const enemies = new Enemies(scene);
    show(enemies, [view({ x: 40, y: 30 })], [view({ x: 20, y: 50 })], 0.5);
    const [body] = visible(scene.layers.bodies);
    const [shadow] = visible(scene.layers.shadows);
    expect([shadow.x, shadow.y]).toEqual([30, 40 + FEET]);
    // It flies: its body is over its shadow, but it covers whoever stands higher.
    expect(body.x).toBe(30);
    expect(shadow.y - body.y).toBeGreaterThanOrEqual(11);
    expect(depths()[0]).toBe(40);
    show(enemies, [view({ x: 10, y: 40 })]);
    expect(body.scale.x).toBeLessThan(0);
    show(enemies, [view({ x: 90, y: 40 })]);
    expect(body.scale.x).toBeGreaterThan(0);
  });

  it('mira a quien va a golpear aunque venga de retroceder, y no se gira a mitad del golpe', () => {
    const enemies = new Enemies(scene);
    const looks = (e: Partial<EnemyView>, ...players: Partial<PlayerView>[]): number => {
      show(enemies, [view({ kind: EnemyKind.Corn, ...e })], undefined, 1, players);
      return Math.sign(visible(scene.layers.bodies)[0].scale.x);
    };
    const player = { x: 90, y: 0, downed: false, absent: false };
    // It has just come: to the heart, at whichever side it is.
    expect(looks({ x: 50 })).toBe(-1);
    expect(looks({ id: 2, x: -50 })).toBe(1);
    // It walks away from the player, warns and fires.
    expect(looks({ x: 50 })).toBe(-1);
    expect(looks({ x: 48 }, player)).toBe(-1);
    expect(looks({ x: 48, state: 'warn' }, player)).toBe(1);
    expect(looks({ x: 46, state: 'strike' }, player)).toBe(1);
    // Whoever is on the ground is not the one, and with nobody else, it is the heart.
    expect(looks({ x: 48, state: 'warn' }, { ...player, downed: true })).toBe(-1);
    expect(looks({ x: -48, state: 'gnaw' }, player)).toBe(1);
    // Right over it, there is no side.
    expect(looks({ x: 90.5, state: 'warn' }, player)).toBe(1);
    // So does one that flies.
    expect(looks({ kind: EnemyKind.Wasp, id: 3, x: 48, state: 'warn' }, player)).toBe(1);
  });

  it('el que no vuela pisa el suelo', () => {
    show(new Enemies(scene), [view({ kind: EnemyKind.Tick, x: 7, y: 8 })]);
    const [body] = visible(scene.layers.bodies);
    expect([body.x, body.y]).toEqual([7, 8 + FEET]);
  });

  it('un jefe lleva siempre una barra ancha, con lo que le falta detrás, que se va con él', () => {
    const enemies = everyone();
    const bars = (hp: number): Sprite[] => {
      show(enemies, [view({ kind: EnemyKind.NestQueen, x: 10, y: 20, hp })]);
      return visible(scene.layers.fx);
    };
    const [behind, bar] = bars(1);
    const whole = bar.scale.x;
    expect(behind.scale.x).toBeGreaterThan(whole);
    expect(bar.scale.y).toBeLessThan(behind.scale.y);
    expect(bar.x).toBeGreaterThan(behind.x);
    expect([bar.x + whole * 2, bar.y < -40]).toEqual([10, true]);
    expect(bars(0.5)).toEqual([behind, bar]);
    expect(bar.scale.x).toBe(whole / 2);
    // Nobody else has it.
    show(enemies, [view({ id: 2 })]);
    expect(visible(scene.layers.fx)).toEqual([]);
    show(enemies, []);
    expect(scene.layers.fx.children).toEqual([]);
  });

  describe('la Reina', () => {
    const queen = (more: Partial<EnemyView> = {}): EnemyView => view({ kind: EnemyKind.NestQueen, ...more });
    const { feet, treads } = ENEMY_CARDS[EnemyKind.NestQueen];

    it('pisa donde está la planta que se come, y su barra va encima de la corona, si se la puede tocar', () => {
      const enemies = everyone();
      show(enemies, [queen({ x: 10, y: 20 })]);
      const [body] = visible(scene.layers.bodies);
      expect([body.x, body.y]).toEqual([10, 20 + feet!]);
      const top = body.y - body.anchor.y * body.texture.height,
        [bar] = visible(scene.layers.fx);
      expect(bar.y).toBeLessThan(top);
      expect(bar.y).toBeGreaterThan(top - 20);
      for (const state of ['dive', 'climb']) {
        show(enemies, [queen({ x: 10, y: 20, state })]);
        expect(visible(scene.layers.fx)).toEqual([]);
      }
      show(enemies, [queen({ x: 10, y: 20, state: 'reel' })]);
      expect(visible(scene.layers.fx)).toHaveLength(2);
      expect(enemies.last(EnemyKind.NestQueen, 0, 0).feet).toEqual({ x: 10, y: 20 + feet! });
    });

    it('se ve a través de ella mientras alguien del equipo está detrás, y nunca de golpe', () => {
      const enemies = everyone();
      const alpha = (x: number, y: number, seconds: number, mate: Partial<PlayerView> = { absent: true }): number => {
        scene.time += seconds;
        scene.frame++;
        const s = { ...snap(queen()), players: [{ id: 0 }, { id: 1, ...mate }] as PlayerView[] };
        enemies.draw({ a: s, b: s, t: 1, me: 0, x, y } as FrameData);
        const seen = visible(scene.layers.bodies).map((sprite) => sprite.alpha);
        expect(new Set(seen).size).toBe(1);
        return seen[0];
      };
      expect(alpha(0, 40, 1)).toBe(1);
      const first = alpha(10, -40, 0.05);
      expect(first).toBeLessThan(1);
      expect(first).toBeGreaterThan(0.7);
      expect(alpha(10, -40, 1)).toBe(0.5);
      const back = alpha(0, 10, 0.05);
      expect(back).toBeGreaterThan(0.5);
      expect(back).toBeLessThan(0.9);
      expect([alpha(60, -40, 1), alpha(0, -90, 1), alpha(0, 10, 1)]).toEqual([1, 1, 1]);
      expect(alpha(0, 40, 1, { x: 10, y: -40 })).toBe(0.5);
      expect(alpha(0, 40, 1, { x: 10, y: -40, absent: true })).toBe(1);
    });

    it('cada cosa que hace se ve entera en el tiempo que dura', () => {
      const { states } = ENEMIES[EnemyKind.NestQueen],
        { clips } = ENEMY_CARDS[EnemyKind.NestQueen];
      const long = (name: string): number => lengthOf(packedArt.get(name)!.timeline);
      for (const state of ['climb', 'dive', 'eat', 'swallow', 'reel'] as const)
        expect([state, long(clips[state].clip)]).toEqual([state, states[state].ticks]);
    });

    it('un golpe la tiñe entera, también el vestido', () => {
      show(everyone(), [queen({ hurt: true })]);
      const { tint } = ENEMY_CARDS[EnemyKind.NestQueen].hurt;
      expect(visible(scene.layers.bodies).filter((s) => s.tint === tint)).toHaveLength(2);
    });

    it('cuando sube por otro lado no cruza el caparazón, y mira hacia dentro', () => {
      const enemies = everyone();
      const from = queen({ x: -100, y: 0, state: 'dive', age: 35 }),
        to = queen({ x: 280, y: 0, state: 'climb', age: 1 });
      show(enemies, [from]);
      const places = [0.2, 0.9].map((t) => {
        show(enemies, [from], [to], t);
        const [body] = visible(scene.layers.bodies);
        return body?.x ?? enemies.last(EnemyKind.NestQueen, 0, 0).feet.x;
      });
      expect(places).toEqual([-100, 280]);
      expect(enemies.last(EnemyKind.NestQueen, 0, 0).flip).toBe(-1);
      // From the edge she walks in, and looks there.
      show(enemies, [queen({ x: 280 })], [queen({ x: 276 })], 1);
      expect(enemies.last(EnemyKind.NestQueen, 0, 0).flip).toBe(-1);
    });

    it('mientras no llega su código se la ve igual, con la barra de los demás', () => {
      show(new Enemies(scene), [queen({ hp: 0.5 })]);
      expect(visible(scene.layers.bodies)).not.toEqual([]);
      expect(visible(scene.layers.fx)).toHaveLength(1);
    });

    it('cada paso levanta polvo y suena cuando cae su peso, y quieta no', () => {
      const enemies = everyone();
      let puffs = 0;
      Object.assign(scene.fx, { puff: () => (puffs += 1), jolt() {} });
      const walk = (dx: number, state = 'walk'): number => {
        puffs = 0;
        heard.length = 0;
        for (let i = 0; i < treads!.every * 4; i++) {
          scene.time += 1 / 30;
          show(enemies, [queen({ state })], [queen({ x: dx, state })]);
        }
        const steps = heard.filter(([cue]) => cue === treads!.sound);
        expect(steps).toHaveLength(puffs / 2);
        for (const [, from] of steps) expect(from).toMatchObject({ x: 1, y: 0, maker: 1 });
        return puffs;
      };
      expect(walk(1)).toBe(8);
      expect(walk(0)).toBe(0);
      expect(walk(1, 'raise')).toBe(0);
    });
  });

  it('lo que hace un rato se ve mientras lo hace, y no después', () => {
    const enemies = everyone();
    const puffs: number[][] = [];
    Object.assign(scene.fx, { puff: (...puff: number[]) => void puffs.push(puff) });
    const seen = (state: string): number => {
      puffs.length = 0;
      for (let i = 0; i < 80; i++) show(enemies, [view({ kind: EnemyKind.NestQueen, x: 10, y: 20, state })]);
      return puffs.length;
    };
    expect(seen('walk')).toBe(0);
    const eating = seen('eat');
    expect(eating).toBeGreaterThan(4);
    expect(eating).toBeLessThan(50);
    // On the plant, which is in front of her.
    expect(puffs[0].slice(0, 2)).toEqual([10, 20 + QUEEN.behind]);
  });

  it('anda también cuando solo sube o baja, y dos seguidos no van al paso', () => {
    /** Everything that is seen of it in two seconds. */
    const film = (dy: number, id = 1): Texture[] => {
      scene.layers = new Layers();
      scene.time = 0;
      const enemies = new Enemies(scene);
      const tick = { kind: EnemyKind.Tick, id };
      return Array.from({ length: 60 }, () => {
        scene.time += 1 / 30;
        show(enemies, [view(tick)], [view({ ...tick, y: dy })]);
        return visible(scene.layers.bodies)[0].texture;
      });
    };
    const drawings = (name: string): Set<Texture> => new Set(packedArt.get(name)!.layers.body!.map((f) => f!.texture));
    expect(new Set(film(3))).toEqual(drawings('tick.walk'));
    expect(new Set(film(0))).toEqual(drawings('tick.rest'));
    expect(film(3, 2)).not.toEqual(film(3, 1));
  });

  it('enseña su vida cuando le falta, encima de la cabeza', () => {
    const enemies = new Enemies(scene);
    show(enemies, [view()]);
    expect(visible(scene.layers.fx)).toEqual([]);
    show(enemies, [view({ hp: 0.5 })]);
    const [bar] = visible(scene.layers.fx),
      [body] = visible(scene.layers.bodies);
    expect(bar.y).toBeLessThan(body.y);
    const half = bar.scale.x;
    show(enemies, [view({ hp: 0.25 })]);
    expect(bar.scale.x).toBeCloseTo(half / 2);
  });

  it('marca en el suelo hasta dónde llega el golpe, solo mientras lo prepara', () => {
    const enemies = new Enemies(scene);
    const pumpkin = { kind: EnemyKind.Pumpkin, x: 9, y: 4 };
    show(enemies, [view({ ...pumpkin, state: 'raise' })]);
    const rings = visible(scene.layers.marks, 'ring');
    expect(new Set(rings.map(({ x, y }) => `${x},${y}`))).toEqual(new Set(['9,4']));
    expect(Math.max(...rings.map(({ scale }) => scale.x * 50))).toBeCloseTo(
      Number(ENEMY_CARDS[pumpkin.kind].rings!.raise),
    );
    // The pale line goes around the red one: it is the one that whoever sees red as dark notices.
    const [inner, outer] = rings.toSorted((a, b) => a.scale.x - b.scale.x);
    expect([inner.tint, outer.tint]).toEqual([0xff3030, 0xffedd0]);
    show(enemies, [view(pumpkin)]);
    expect(visible(scene.layers.marks, 'ring')).toEqual([]);
  });

  it('una planta que va al corazón late en el suelo, y deja de hacerlo cuando alguien la atiende', () => {
    const enemies = new Enemies(scene);
    const chili = { kind: EnemyKind.Chili, x: 9, y: 4 };
    const sizes = [0, 0.2].map((time) => {
      scene.time = time;
      show(enemies, [view({ ...chili, state: 'loose' })]);
      const [ring] = visible(scene.layers.marks, 'ring');
      expect([ring.x, ring.y]).toEqual([9, 4]);
      // Not the red of a blow.
      expect(ring.tint).toBe(0xffc040);
      return ring.scale.x;
    });
    expect(sizes[0]).not.toBe(sizes[1]);
    show(enemies, [view(chili)]);
    expect(visible(scene.layers.marks, 'ring')).toEqual([]);
  });

  it('da su luz, y si arde, la del fuego en su lugar', () => {
    const enemies = new Enemies(scene);
    const { light } = ENEMY_CARDS[EnemyKind.Pumpkin];
    const pumpkin = { kind: EnemyKind.Pumpkin, x: 9, y: 4 };
    show(enemies, [view()]);
    expect(lit).toEqual([]);
    show(enemies, [view(pumpkin)]);
    expect(lit).toEqual([[9, 4, light]]);
    show(enemies, [view({ ...pumpkin, burning: true })]);
    expect(lit).toHaveLength(2);
    expect(lit[1][2]).not.toBe(light);
  });

  it('del que cae se sabe cómo se veía: el más cercano de su clase', () => {
    const enemies = new Enemies(scene);
    show(enemies, [
      view({ id: 1, x: 50 }),
      view({ id: 2, x: 11, y: 1 }),
      view({ id: 3, x: 30 }),
      view({ id: 4, x: 10, kind: EnemyKind.Tick }),
    ]);
    const { feet, lift } = enemies.last(EnemyKind.Wasp, 10, 0);
    expect(feet).toEqual({ x: 11, y: 1 + FEET });
    expect(lift).toBeGreaterThanOrEqual(11);
  });

  it('al irse no deja nada en la pantalla', () => {
    const enemies = new Enemies(scene);
    show(enemies, [view({ kind: EnemyKind.Tick, hurt: true })]);
    expect(scene.layers.bodies.children.length).toBeGreaterThan(1);
    show(enemies, []);
    const { bodies, shadows, marks, fx } = scene.layers;
    expect([bodies, shadows, marks, fx].flatMap((layer) => layer.children)).toEqual([]);
  });

  it('el destello del daño lo tapa a él y no a quien está delante', () => {
    const enemies = new Enemies(scene),
      bitten = [view({ kind: EnemyKind.Tick, y: 20, hurt: true })];
    show(enemies, bitten);
    enemies.struck(EnemyKind.Tick, 0, 20);
    show(enemies, bitten);
    const over = depths();
    expect(Math.min(...over)).toBe(20);
    expect(Math.max(...over)).toBeGreaterThan(20.005);
    expect(Math.max(...over)).toBeLessThan(20.1);
  });
});

it('lo que se dibuja una vez va donde se dice, a su altura y hacia su lado, y queda delante de lo que está detrás', () => {
  const oneShots = new OneShots(scene);
  const look = (): number[][] =>
    visible(scene.layers.bodies).map((s, i) => [s.x, s.y, s.scale.x, depths()[i], s.anchor.x, s.anchor.y]);
  oneShots.add(art(3), 4, 50, { flip: -1, lift: 12 });
  oneShots.draw();
  expect(look()).toEqual([[4, 38, -1, 50, 0.25, 0.75]]);
  scene.time += 1;
  oneShots.draw();
  // The same sprite for the next one, and nothing stays from the first.
  oneShots.add(art(3), 6, 70);
  oneShots.draw();
  expect(look()).toEqual([[6, 70, 1, 70, 0.25, 0.75]]);
});

it('un cuerpo no se ve hasta que se dibuja, mide lo que su entidad y no gasta en las capas que no tiene', () => {
  const figure = new Figure(scene.layers, Texture.EMPTY);
  expect(figure.body.visible).toBe(false);
  figure.draw(art(1), 0, 0, 0, createStance());
  expect([scene.layers.bodies, scene.layers.shadows].map((l) => l.children.length)).toEqual([1, 0]);
  expect(figure.height).toBe(9);
});

it('cada clip lleva su tiempo: el que se repite, el de la página; el de los pasos, el de la bestia; el que no, el de su estado; el del golpe, el del golpe', () => {
  const stance = { ...createStance(), time: 10, id: 2, age: 4, left: 1, steps: 3 };
  const once: ClipArt = { ...art(1), timeline: timelineOf({ ticks: [3, 3], loop: false, impact: 1 }) },
    loop: ClipArt = { ...art(1), timeline: timelineOf({ ticks: [3, 3], loop: true, impact: null }) };
  expect(ticksInto(play('tick.walk'), once, stance)).toBe(4);
  expect(ticksInto(play('tick.walk'), loop, stance)).toBe(310);
  // Two steps in each turn.
  expect(ticksInto(stride('beast.walk'), loop, stance)).toBe(9);
  expect(ticksInto(toBlow('tick.bite'), once, stance)).toBe(2);
  expect(ticksInto(fromBlow('tick.bite'), once, stance)).toBe(7);
});

it('cada fotograma sale de su trozo del atlas y se sujeta por los pies de la entidad', () => {
  // What a frame says, back in the numbers of the packer.
  const said = (frame: Frame | null | undefined): number[] | null => {
    if (!frame) return null;
    const { x, y, width, height } = frame.texture.frame;
    // Never at the very edge, where the last decimal would decide which pixel is seen: see `INSIDE`.
    for (const side of [x, y]) {
      expect(side % 1).toBeGreaterThan(1e-4);
      expect(side % 1).toBeLessThan(0.01);
    }
    // They look a little inside of their place.
    return [
      Math.floor(x),
      Math.floor(y),
      width,
      height,
      ...[-frame.ax * width, -frame.ay * height].map((v) => Math.round(v) || 0),
    ];
  };
  const textures = [...packedArt.values()].flatMap(({ layers }) => Object.values(layers).flat());
  expect(new Set(textures.map((f) => f?.texture.source ?? source))).toEqual(new Set([source]));
  for (const packed of Object.values(PACKED).map(lengthen))
    for (const [name, { layers }] of Object.entries(packed.clips)) {
      const clip = packedArt.get(name)!;
      const cut = Object.fromEntries(Object.entries(clip.layers).map(([layer, list]) => [layer, list.map(said)]));
      const expected = Object.entries(layers).map(([layer, list]) => [
        layer,
        list.map((n) => packed.frames[n] ?? null),
      ]);
      expect(cut).toEqual(Object.fromEntries(expected));
    }
  // As high as it gets while it lives, in every clip: what goes over its head must not jump.
  const heights = ['tick.walk', 'tick.rest', 'tick.bite', 'tick.hurt', 'tick.die'].map((n) => packedArt.get(n)!.height);
  const packed = lengthen(PACKED.day);
  const tops = ['tick.walk', 'tick.rest'].flatMap((n) => packed.clips[n].layers.body!);
  expect(heights).toEqual(Array(5).fill(Math.max(...tops.map((n) => -packed.frames[n][5]))));
});

it('quien acaba de llegar no avisa de ningún golpe', () => {
  const { ring, edge } = new Actors(scene).get(1);
  expect([ring.visible, edge.visible]).toEqual([false, false]);
});

it('la noche tapa el suelo y las sombras, y nada de lo que hay que ver', () => {
  const { world, land, soil, shadows, veil, dark, halos, emit, roots, cracks, marks, bodies, shots, fx, air, signs } =
    scene.layers;
  const order = [land, soil, shadows, veil, dark, halos, emit, roots, cracks, marks, bodies, shots, fx, air, signs];
  expect(world.children.map((layer) => order.indexOf(layer))).toEqual(order.map((_, i) => i));
});

it('lo que se pide para más tarde no se ve hasta entonces, y se ve entero', () => {
  const oneShots = new OneShots(scene);
  oneShots.add(art(3), 4, 50, { after: 6 });
  const seen: boolean[] = [];
  for (let i = 0; i < 12; i++) {
    scene.time = (i + 0.5) / 30;
    oneShots.draw();
    seen.push(visible(scene.layers.bodies).length > 0);
  }
  expect(seen.map((yes, i) => (yes ? i : -1)).filter((i) => i >= 0)).toEqual([6, 7, 8]);
});

it('la bomba sale de la mano, sube y cae al suelo justo cuando estalla; un grano va siempre a la misma altura', () => {
  const shots = new Shots(scene);
  /** Pixels over its shadow. */
  const heights = (kind: typeof Shot.Bomb | typeof Shot.Kernel): number[] =>
    [1, 0.75, 0.5, 0.25, 0].map((left) => {
      const empty = { shots: new Map() };
      const ghosts = [{ kind, x: 100, y: 200, life: BOMB.flight * left }];
      shots.draw({ a: empty, b: empty, t: 1, me: 1, ghosts } as unknown as FrameData);
      return 200 - visible(scene.layers.shots)[0].y;
    });
  const [hand, up, top, down, floor] = heights(Shot.Bomb);
  expect([hand, floor]).toEqual([5, 0]);
  expect(up).toBeGreaterThan(hand);
  expect(top).toBeGreaterThan(up);
  expect(top).toBeGreaterThan(down);
  expect(down).toBeGreaterThan(floor);
  expect(visible(scene.layers.shadows)[0].y).toBe(200);
  expect(new Set(heights(Shot.Kernel))).toEqual(new Set([5]));
});
