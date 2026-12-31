import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ENEMIES,
  EnemyKind,
  Stage,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type Enemy,
  type Snapshot,
} from '@ce/shared';
import type { Assets, ClipArt, ClipName, Frame } from '../src/art/atlas.ts';
import type { LayerName } from '../src/art/drawing.ts';
import { frameAt, lengthOf, timelineOf } from '../src/art/timeline.ts';
import { ENEMY_CARDS } from '../src/entities/index.ts';
import { createStance, play, pose } from '../src/render/clips.ts';
import { Enemies } from '../src/render/enemies.ts';
import { Figure, GLOW } from '../src/render/figure.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { arrived, type FrameData } from '../src/render/moment.ts';
import { OneShots } from '../src/render/one-shots.ts';
import { packedClips } from './packed.ts';

const EVERY = 2;
const source = new TextureSource({ width: 2048, height: 2048 });
const packed = packedClips(source);

/** A clip where each frame is another picture. The real ones will change with every new drawing. */
function art(ticks: number[], how: { loop?: true; impact?: number; layers?: LayerName[] } = {}): ClipArt {
  const { loop = false, impact = null, layers = ['body'] } = how;
  const frames = (): Frame[] => ticks.map(() => ({ texture: new Texture({ source }), ax: 0.5, ay: 1 }));
  return {
    timeline: timelineOf({ ticks, loop, impact }),
    layers: Object.fromEntries(layers.map((layer) => [layer, frames()])),
    height: 9,
  };
}
const card = ENEMY_CARDS[EnemyKind.Tick];
const WALK = card.clips.walk.clip,
  REST = card.clips.walk.resting!,
  BITE = card.clips.warn.clip,
  HURT = card.hurt.clip!,
  DIE = card.death.clip!;
const clips = new Map<ClipName, ClipArt>([
  [WALK, art([3, 3], { loop: true, layers: ['ground', 'body', 'glow'] })],
  [REST, art([9, 6], { loop: true })],
  [BITE, art([5, 5, 2, 4], { impact: 2 })],
  [HURT, art([2, 2])],
  [DIE, art([2, 3, 3, 4])],
]);
const assets = { clip: (name) => clips.get(name)!, sprite: () => Texture.EMPTY } as Partial<Assets> as Assets;

let scene: Scene;
beforeEach(() => {
  const nothing = { add() {}, puff() {} };
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 0, frame: 0 } as unknown as Scene;
});

const visible = (container: { children: unknown[] }): Sprite[] =>
  (container.children as Sprite[]).filter((s) => s.visible);
/** The number of the frame of that clip that is on the screen, or -1. */
const seen = (name: ClipName): number => {
  const shown = new Set(visible(scene.layers.bodies).map((s) => s.texture));
  return clips.get(name)!.layers.body!.findIndex((frame) => shown.has(frame!.texture));
};

describe('la línea de tiempo de un clip', () => {
  const bite = timelineOf({ ticks: [4, 6, 2, 3], loop: false, impact: 2 });

  it('enseña cada fotograma lo que dura, y el último se queda', () => {
    expect([-5, 0, 3.9, 4, 9.9, 10, 11.9, 12, 99].map((t) => frameAt(bite, t))).toEqual([0, 0, 0, 1, 1, 2, 2, 3, 3]);
    expect(bite.blow).toBe(10);
    expect(lengthOf(bite)).toBe(15);
  });

  it('un bucle vuelve a empezar', () => {
    const walk = timelineOf({ ticks: [1, 2], loop: true, impact: null });
    expect([0, 1, 2.9, 3, 4, 300].map((t) => frameAt(walk, t))).toEqual([0, 1, 1, 0, 1, 0]);
    expect(walk.blow).toBe(0);
  });
});

describe('en las fichas', () => {
  const states = Object.values(EnemyKind).flatMap((kind) =>
    Object.entries(ENEMY_CARDS[kind].clips).map(([state, clip]) => ({ kind, state, clip })),
  );

  it('lo que se ancla al golpe tiene fotograma de golpe, y el aviso dice en shared cuánto dura', () => {
    const wrong = states.filter(({ kind, state, clip }) => {
      if (clip.pace === 'time') return false;
      const { blow } = packed.get(clip.clip)!.timeline;
      return blow === 0 || (clip.pace === 'toBlow' && ENEMIES[kind].states[state].ticks === undefined);
    });
    expect(wrong).toEqual([]);
  });

  it('un clip con golpe nunca va por su cuenta', () => {
    const loose = states.filter(({ clip }) => clip.pace === 'time' && packed.get(clip.clip)!.timeline.blow > 0);
    expect(loose).toEqual([]);
  });
});

/** A tick next to the heart, seen as the client sees it: from snapshots, and between one and the next. */
function battle(prepare: (w: World, e: Enemy) => void = () => {}) {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.enemies = [];
  w.plots.forEach((plot) => (plot.stage = Stage.Empty));
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  const enemy = w.spawnEnemy(EnemyKind.Tick, 60, 0)!;
  prepare(w, enemy);
  const oneShots = new OneShots(scene);
  const enemies = new Enemies(scene);
  let a: Snapshot = decodeSnapshot(encodeSnapshot(w)),
    b = a;
  /** Advances the world one snapshot and draws the way to it in several frames. */
  const advance = (look: (now: number, f: FrameData) => void): void => {
    for (let i = 0; i < EVERY; i++) w.step();
    a = b;
    b = decodeSnapshot(encodeSnapshot(w));
    for (const t of [0.25, 0.5, 0.75, 1]) {
      scene.time += EVERY / 4 / TICK_RATE;
      scene.frame++;
      const f = { a, b, t } as FrameData;
      enemies.draw(f);
      oneShots.draw();
      look(a.tick + t * (b.tick - a.tick), f);
    }
  };
  return { w, enemy, enemies, oneShots, advance };
}

describe('un golpe', () => {
  it('se ve en el fotograma de impacto justo cuando la simulación golpea, vaya como vaya el reloj', () => {
    const { w, enemy, advance } = battle();
    const step = w.step.bind(w);
    let landed = Infinity;
    w.step = () => {
      const before = enemy.state;
      step();
      if (before === 'warn' && enemy.state === 'strike') landed = Math.min(landed, w.tick);
    };
    const bites: { now: number; frame: number }[] = [];
    for (let i = 0; i < 40; i++) {
      // The clock of the page runs wild: the blow must not notice.
      scene.time += i % 3;
      advance((now) => bites.push({ now, frame: seen(BITE) }));
    }
    const { timeline } = clips.get(BITE)!;
    const near = bites.filter(({ now }) => now >= landed - timeline.blow && now < landed + 9);
    expect(near.length).toBeGreaterThan(20);
    for (const { now, frame } of near)
      expect([now, frame]).toEqual([now, frameAt(timeline, timeline.blow + now - landed)]);
    expect(near.find(({ now }) => now === landed)!.frame).toBe(2);
  });

  it('anda si se mueve, y descansa si no', () => {
    const { w, enemy, advance } = battle();
    advance(() => expect(seen(WALK)).toBeGreaterThanOrEqual(0));
    w.step = () => {
      w.tick++;
    };
    const rest = new Set<number>();
    advance(() => {});
    for (let i = 0; i < 20; i++) advance(() => rest.add(seen(REST)));
    expect(rest).toEqual(new Set([0, 1]));
    expect(enemy.state).toBe('walk');
  });
});

describe('las capas', () => {
  it('cada una está en su sitio, y lo que brilla lleva su nombre', () => {
    const { advance } = battle();
    advance(() => {});
    const { bodies, shadows } = scene.layers;
    const [body, glow] = visible(bodies);
    expect(visible(bodies)).toHaveLength(2);
    expect(glow.label).toBe(GLOW);
    expect(body.label).not.toBe(GLOW);
    const depthOf = (sprite: Sprite): number => scene.layers.crowd.all.find((one) => one.sprite === sprite)!.depth;
    expect(depthOf(glow)).toBeGreaterThan(depthOf(body));
    expect(glow.position).toMatchObject({ x: body.x, y: body.y });
    // Its own shadow, and not the one that everybody gets.
    const own = clips.get(WALK)!.layers.ground!.map((frame) => frame!.texture);
    expect(visible(shadows).map((s) => own.includes(s.texture))).toEqual([true]);
  });

  const frame = clips.get(WALK)!.layers.body![0];
  const everything: ClipArt = {
    timeline: timelineOf({ ticks: [1, 1], loop: true, impact: null }),
    layers: { ground: [frame, frame], body: [frame, frame], team: [frame, frame], glow: [frame, null] },
    height: 9,
  };

  it('el equipo lleva el color del jugador, y al volar la sombra se queda en el suelo', () => {
    const { layers } = scene;
    const figure = new Figure(layers, Texture.EMPTY);
    figure.draw(everything, 0, 10, 20, { ...createStance(), lift: 13, color: 0x123456, flip: -1 });
    figure.depth = 20;
    figure.alpha = 0.5;
    const [body, team, glow] = visible(layers.bodies),
      [ground] = visible(layers.shadows);
    expect([ground.y, body.y, team.y, glow.y]).toEqual([20, 7, 7, 7]);
    expect([ground.tint, body.tint, team.tint, glow.tint]).toEqual([0xffffff, 0xffffff, 0x123456, 0xffffff]);
    expect([ground, body, team, glow].map((s) => [s.scale.x, s.alpha])).toEqual(Array(4).fill([-1, 0.5]));
    expect(layers.crowd.all.map((one) => one.sprite)).toEqual([body, team, glow]);
    const depths = layers.crowd.all.map((one) => one.depth);
    expect(depths).toEqual(depths.toSorted((p, q) => p - q));
    expect(figure.height).toBe(9);
    // The light darkens the others, so only what shines may have the name.
    expect([ground, body, team, glow].map((s) => s.label === GLOW)).toEqual([false, false, false, true]);

    figure.draw(everything, 1, 10, 20, createStance());
    expect(visible(layers.bodies)).toEqual([body, team]);
  });

  it('quien no está entre los cuerpos también lleva las patas debajo', () => {
    const { layers } = scene;
    const legs = art([1], { layers: ['legs', 'body', 'glow'] });
    new Figure(layers, Texture.EMPTY, layers.shots).draw(legs, 0, 0, 0, createStance());
    const order = (['legs', 'body', 'glow'] as const).map((layer) => legs.layers[layer]![0]!.texture);
    expect(visible(layers.shots).map((s) => s.texture)).toEqual(order);
  });

  it('un clip no deja nada del de antes, y al irse no queda ningún sprite', () => {
    const { layers } = scene;
    const figure = new Figure(layers, Texture.EMPTY);
    figure.draw(everything, 0, 0, 0, { ...createStance(), lift: 2, flip: -1 });
    pose(assets, figure, play(REST), 5, 6, { ...createStance(), moving: true });
    expect(visible(layers.shadows)).toEqual([]);
    expect(visible(layers.bodies)).toEqual([figure.body]);
    expect(figure.body).toMatchObject({ x: 5, y: 6, tint: 0xffffff });
    expect(figure.body.scale.x).toBe(1);
    figure.hide();
    expect([...visible(layers.shadows), ...visible(layers.bodies)]).toEqual([]);
    figure.destroy();
    expect([...layers.shadows.children, ...layers.bodies.children]).toEqual([]);
  });
});

describe('el daño y la muerte', () => {
  it('el daño va encima de lo que esté haciendo, sin taparlo, y se ve entero', () => {
    const { w, enemy, enemies, advance } = battle();
    while (enemy.state !== 'warn') advance(() => {});
    w.hurtEnemy(enemy, 1, 0, 0, 0, 0);
    // As the game does with the event.
    const { x, y } = enemy;
    enemies.struck(EnemyKind.Tick, x, y);
    const over: { hurt: number; bite: number; tint: number }[] = [];
    const [body] = visible(scene.layers.bodies);
    for (let i = 0; i < 4; i++) advance(() => over.push({ hurt: seen(HURT), bite: seen(BITE), tint: body.tint }));
    const during = over.filter(({ hurt }) => hurt >= 0);
    expect(new Set(during.map(({ hurt }) => hurt))).toEqual(new Set([0, 1]));
    // The blow was known before the first of these frames.
    expect(during).toHaveLength((lengthOf(clips.get(HURT)!.timeline) / EVERY) * 4 - 1);
    expect(over.every(({ bite }) => bite >= 0)).toBe(true);
    expect(over[0].tint).toBe(ENEMY_CARDS[EnemyKind.Tick].hurt.tint);
    expect(over.at(-1)).toMatchObject({ hurt: -1, tint: 0xffffff });
  });

  it('al aparecer se ve entero su nacimiento, y luego lo que hace', () => {
    const { enemy, enemies, advance } = battle();
    const birth = card.birth as { clip?: ClipName };
    birth.clip = DIE;
    enemies.born(enemy.id);
    const film: { born: number; walking: boolean }[] = [];
    for (let i = 0; i < 8; i++) advance(() => film.push({ born: seen(DIE), walking: seen(WALK) >= 0 }));
    delete birth.clip;
    const during = film.filter(({ born }) => born >= 0);
    expect([...new Set(during.map(({ born }) => born))]).toEqual([0, 1, 2, 3]);
    expect(film.every(({ born, walking }) => born >= 0 !== walking)).toBe(true);
    expect(film.at(-1)!.walking).toBe(true);
  });

  it('si ya hace otra cosa, no se le ve nacer', () => {
    const { enemy, enemies, advance } = battle();
    const birth = card.birth as { clip?: ClipName };
    while (enemy.state !== 'warn') advance(() => {});
    advance(() => {});
    birth.clip = DIE;
    enemies.born(enemy.id);
    const film: number[] = [];
    advance(() => film.push(seen(DIE)));
    delete birth.clip;
    expect(new Set(film)).toEqual(new Set([-1]));
  });

  it('el fuego va encima de lo que haga, da su luz y se apaga con él', () => {
    const lit: unknown[] = [];
    Object.assign(scene.lights, { add: (_x: number, _y: number, light: unknown) => void lit.push(light) });
    const { enemy, advance } = battle();
    const { burning } = card,
      { clip } = burning;
    burning.clip = HURT;
    enemy.burn = 12;
    const film: { fire: boolean; walking: boolean; lit: boolean }[] = [];
    for (let i = 0; i < 10; i++)
      advance(() => {
        film.push({ fire: seen(HURT) >= 0, walking: seen(WALK) >= 0, lit: lit.includes(burning.light) });
        lit.length = 0;
      });
    Object.assign(burning, { clip });
    expect(film.some(({ fire }) => fire)).toBe(true);
    expect(film.every(({ fire, walking, lit: light }) => walking && fire === light)).toBe(true);
    expect(film.at(-1)!.fire).toBe(false);
  });

  it('la muerte empieza donde y cuando se deja de ver al enemigo, y se ve entera aunque ya no exista', () => {
    const { w, enemy, enemies, oneShots, advance } = battle();
    advance(() => {});
    const { x, y } = enemy;
    w.hurtEnemy(enemy, 999, 0, 0, 0, 0);
    const film: number[] = [],
      alive: boolean[] = [];
    let shown = false;
    for (let i = 0; i < 9; i++)
      advance((_, f) => {
        film.push(seen(DIE));
        alive.push(seen(WALK) >= 0);
        // As the game does with the event, before the frame in which the enemy is gone.
        if (shown || f.t !== 0.5) return;
        const { feet, lift, flip } = enemies.last(EnemyKind.Tick, x, y);
        oneShots.add(clips.get(DIE)!, feet.x, feet.y, { flip, lift });
        shown = true;
        expect([feet.y - y, lift, flip]).toEqual([5, 0, -1]);
      });
    expect(w.enemies).toEqual([]);
    // Whole, without a gap before it and without anything left.
    expect(new Set(film)).toEqual(new Set([-1, 0, 1, 2, 3]));
    const first = film.indexOf(0);
    expect(alive).toEqual(film.map((_, i) => i < first));
    expect(film.slice(first, first + 24)).not.toContain(-1);
    expect(film.at(-1)).toBe(-1);
    expect(visible(scene.layers.bodies)).toEqual([]);
  });

  it('lo que se dibuja una vez usa otra vez los mismos sprites', () => {
    const oneShots = new OneShots(scene);
    for (let i = 0; i < 5; i++) {
      oneShots.add(clips.get(HURT)!, i, 0);
      oneShots.add(clips.get(HURT)!, i, 50);
      oneShots.draw();
      expect(visible(scene.layers.bodies).map((s) => [s.x, s.y])).toEqual([
        [i, 0],
        [i, 50],
      ]);
      scene.time += 1;
      oneShots.draw();
      expect(visible(scene.layers.bodies)).toEqual([]);
    }
    expect(scene.layers.bodies.children).toHaveLength(2);
  });

  it('un suceso ya se ve medio tick antes del suyo', () => {
    const { w } = battle();
    const a = decodeSnapshot(encodeSnapshot(w)),
      b = { ...a, tick: a.tick + 2 };
    expect([0, 0.5, 0.74, 0.75, 1].map((t) => arrived({ a, b, t }))).toEqual([false, false, false, true, true]);
  });

  it('del que no se vio, lo que se sabe es dónde cayó', () => {
    expect(battle().enemies.last(EnemyKind.Wasp, 7, 8)).toEqual({ feet: { x: 7, y: 13 }, lift: 0, flip: 1 });
  });
});
