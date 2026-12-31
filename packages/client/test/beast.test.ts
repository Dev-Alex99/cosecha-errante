import { Container, Point, Texture, TextureSource, type Sprite, type TilingSprite } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import {
  ARENA_RX,
  BEAST,
  Biome,
  Crop,
  Ev,
  Leg,
  MOUTH,
  Phase,
  TICK_RATE,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type Snapshot,
} from '@ce/shared';
import { frameAt, lengthOf } from '../src/art/timeline.ts';
import {
  BEAST_CLIPS,
  BEAST_GESTURES,
  BREATH,
  DUST,
  SPARKS,
  SWALLOWS,
  heart,
  type Reaction,
} from '../src/entities/beast.ts';
import { cardOf } from '../src/entities/events.ts';
import { CROP_CARDS } from '../src/entities/index.ts';
import { Beast } from '../src/render/beast.ts';
import { BEAT, RACE, heartbeat } from '../src/render/clips.ts';
import type { Fx } from '../src/render/fx.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Pass } from '../src/render/pass.ts';
import { stepsAt } from '../src/render/way.ts';
import { PASS_CLIPS, SUNRISE } from '../src/entities/gate.ts';
import { Scenery } from '../src/render/scenery.ts';
import { packedClips } from './packed.ts';

const source = new TextureSource({ width: 2048, height: 2048 });
const packed = packedClips(source);
let scene: Scene;
let beast: Beast;
let ground: TilingSprite;
/** The clips that were asked for in the last frame. */
let asked: string[];

beforeEach(() => {
  const nothing = { add() {}, puff() {} };
  const assets = {
    sprite: () => Texture.EMPTY,
    clip: (name: string) => {
      asked.push(name);
      return packed.get(name)!;
    },
    leg: new Texture(),
    shell: new Texture(),
  };
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 0, frame: 0 } as unknown as Scene;
  ground = Object.assign(new Container(), { tilePosition: new Point() }) as unknown as TilingSprite;
  asked = [];
  beast = new Beast(scene, new Scenery(scene, ground));
  beast.pass = new Pass(scene, beast.mountains, false);
});

const FRAME = { x: 0, y: 0, width: 100, height: 100 };
const moment = (a: Snapshot, b: Snapshot, t: number): FrameData => ({ a, b, t, biome: Biome.Forest }) as FrameData;
const see = (change: object = {}): Snapshot => {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  // Neither hungry nor content.
  Object.assign(w, { food: 40, content: false }, change);
  return decodeSnapshot(encodeSnapshot(w));
};
/** The clips of its head. */
const HEADS = Object.fromEntries(
  [...Object.values(BEAST_CLIPS), ...Object.values(BEAST_GESTURES)].map((clip) => [clip.clip, clip]),
);
/** What its head and its heart look like. */
function draw(s: Snapshot | null, seconds = 0.1): string[] {
  scene.time += seconds;
  asked = [];
  beast.draw(seconds, s && moment(s, s, 1), FRAME);
  return [...new Set(asked)];
}
/** Long enough for it to swallow whatever makes it hurry. */
function swallow(s: Snapshot): void {
  draw(s);
  draw(s, SWALLOWS / TICK_RATE + 0.01);
}
/** Which frame of that clip its head shows. */
function frameOf(clip: string): number {
  const shown = new Set(
    (scene.layers.land.children as Sprite[]).flatMap((s) => (s.visible && s.anchor ? [s.anchor.y] : [])),
  );
  return packed.get(clip)!.layers.body!.findIndex((frame) => shown.has(frame!.ay));
}

it('la cabeza y el corazón dicen cómo está', () => {
  expect(draw(null)).toEqual(['beast.walk', 'heart.beat']);
  expect(draw(see({ food: 5 }))).toEqual(['beast.hungry', 'heart.beat']);
  expect(draw(see({ beastHp: 20, food: 0 }))).toEqual(['beast.stop', 'heart.weak']);
  expect(draw(see({ phase: Phase.Lost }))).toEqual(['beast.die', 'heart.beat']);
  expect(draw(see({ haste: 60 }))).toEqual(['beast.walk', 'heart.beat']);
  swallow(see({ haste: 60 }));
  expect(draw(see({ haste: 60 }))).toEqual(['beast.run', 'heart.race']);
  // That it may die matters more.
  expect(draw(see({ haste: 60, beastHp: 20 }))).toEqual(['beast.run', 'heart.weak']);
});

it('mientras come o se queja, eso es lo que hace su cabeza', () => {
  const s = see();
  for (const reaction of ['eat', 'eatChili', 'eatPumpkin', 'pain', 'go'] as const) {
    draw(s, 5);
    beast.react(reaction);
    // Halfway through a tick: no clip changes its frame there.
    draw(s, 0.25);
    const { layers, timeline } = packed.get(`beast.${reaction}`)!;
    const now = frameAt(timeline, 0.25 * TICK_RATE);
    // The head is always the same picture: the jaw and the eye are what changes.
    const expected = [layers.legs, layers.body, layers.glow].flatMap((frames) => frames?.[now]?.texture ?? []);
    const shown = (scene.layers.land.children as Sprite[]).filter((one) => one.visible).map((one) => one.texture);
    expect(expected.length).toBeGreaterThan(1);
    expect(shown).toEqual(expect.arrayContaining(expected));
  }
});

const CONTENT = { food: 60, content: true };
/** What is seen of its shell and of its head, apart from the head itself. */
const flowers = (): string[] => [...new Set(asked)].filter((name) => /bloom|crown/.test(name));
const OPEN = ['bloom.whiteSway', 'bloom.pinkSway', 'bloom.goldSway'];

it('contenta, su caparazón florece desde el corazón, y al dejar de estarlo se cierra hacia él', () => {
  draw(see());
  expect(flowers()).toEqual([]);
  const s = see(CONTENT);
  draw(s);
  // Not while it is still on its way to its mouth.
  draw(s, (SWALLOWS - 1) / TICK_RATE);
  expect(flowers()).toEqual([]);
  const petals = new Set(
    [...packed]
      .flatMap(([name, { layers }]) => (name.startsWith('bloom') ? (layers.body ?? []) : []))
      .map((f) => f?.texture),
  );
  const isFlower = (one: Sprite): boolean => one.visible && petals.has(one.texture);
  /** How far from the heart there are flowers. */
  const reach = (): number[] =>
    (scene.layers.land.children as Sprite[]).filter(isFlower).map(({ x, y }) => Math.hypot(x, y));
  const spread: number[][] = [];
  let opening = false;
  for (let i = 0; i < 40; i++) {
    draw(s, 0.05);
    spread.push(reach());
    opening ||= flowers().includes('bloom.white');
  }
  const clumps = (scene.layers.land.children as Sprite[]).filter(isFlower);
  const swaying = new Set(clumps.map((one) => one.texture));
  const first = new Set<Texture>();
  for (let i = 0; i < 60; i++) {
    draw(s, 0.05);
    first.add(clumps[0].texture);
  }
  const [some, all] = [spread[9], spread[39]];
  // First they open, and then each one sways by itself.
  expect(opening).toBe(true);
  expect(swaying.size).toBeGreaterThan(OPEN.length);
  expect(first.size).toBeGreaterThan(1);
  expect(some.length).toBeGreaterThan(0);
  expect(some.length).toBeLessThan(all.length);
  // Nobody opens before those that are closer.
  expect(all.filter((far) => far < Math.max(...some))).toHaveLength(some.length - 1);
  expect(all.length).toBeGreaterThan(20);
  expect(flowers()).toEqual(expect.arrayContaining([...OPEN, 'beast.crown']));

  const sad = see();
  for (let i = 0; i < 16; i++) draw(sad, 0.05);
  const left = reach();
  expect(left.length).toBeLessThan(all.length);
  expect(Math.max(...left)).toBeLessThan(Math.max(...all));
  for (let i = 0; i < 40; i++) draw(sad, 0.05);
  expect([reach(), flowers()]).toEqual([[], []]);
  const crowns = new Set(packed.get('beast.crown')!.layers.body!.map((f) => f?.texture));
  expect((scene.layers.land.children as Sprite[]).some((one) => one.visible && crowns.has(one.texture))).toBe(false);
});

it('florece cuando empieza la partida, sigue así si llega y no si muere', () => {
  const after = (phase: number): boolean => {
    const s = see({ ...CONTENT, phase });
    draw(s);
    for (let i = 0; i < 60; i++) draw(s, 0.05);
    return flowers().length > 0;
  };
  expect([Phase.Lobby, Phase.Playing, Phase.Won, Phase.Lost].map(after)).toEqual([false, true, true, false]);
  draw(null);
  for (let i = 0; i < 60; i++) draw(null, 0.05);
  expect(flowers()).toEqual([]);
});

it('las flores de su cabeza van con ella, haga lo que haga', () => {
  const s = see(CONTENT);
  for (let i = 0; i < 60; i++) draw(s, 0.05);
  const frames = (is: (name: string) => boolean): Set<Texture | undefined> =>
    new Set([...packed].flatMap(([name, { layers }]) => (is(name) ? layers.body! : [])).map((frame) => frame?.texture));
  const crowns = frames((name) => name === 'beast.crown');
  const heads = frames((name) => name in HEADS);
  /** Where the sheet on which it was drawn starts. */
  const corner = (of: Set<Texture | undefined>): Point => {
    const { x, y, anchor, texture } = (scene.layers.land.children as Sprite[]).find(
      (one) => one.visible && of.has(one.texture),
    )!;
    return new Point(x - anchor.x * texture.width, y - anchor.y * texture.height);
  };
  const [crown, head] = [corner(crowns), corner(heads)];
  const places = new Set<number>();
  for (const reaction of ['eat', 'pain', 'sigh'] as const) {
    beast.react(reaction);
    for (let i = 0; i < 8; i++) {
      draw(s, 0.11);
      const [flowers, face] = [corner(crowns), corner(heads)];
      places.add(face.y);
      // Each is drawn on a whole pixel.
      expect(Math.abs(flowers.x - crown.x - (face.x - head.x))).toBeLessThanOrEqual(1);
      expect(Math.abs(flowers.y - crown.y - (face.y - head.y))).toBeLessThanOrEqual(1);
    }
  }
  expect(places.size).toBeGreaterThan(1);
});

it('primero acaba lo que mastica y luego dice que está contenta', () => {
  const s = see(CONTENT);
  const head = (): string => draw(s, 0.1).find((name) => name !== 'beast.walk' && name.startsWith('beast.'))!;
  draw(s);
  beast.react('eat');
  expect(head()).toBe('beast.eat');
  beast.react('pleased');
  expect(head()).toBe('beast.eat');
  draw(s, 1);
  expect(head()).toBe('beast.pleased');
  draw(s, 5);
  expect(head()).toBe('beast.content');
  // At once if its mouth is empty.
  beast.react('pleased');
  expect(head()).toBe('beast.pleased');
  // Something else may happen to it before.
  draw(s, 5);
  beast.react('eat');
  beast.react('pleased');
  beast.react('pain');
  expect(head()).toBe('beast.pain');
  draw(s, 3);
  expect(head()).toBe('beast.pleased');
  // It has already stopped being so: there is nothing left to say.
  draw(s, 5);
  beast.react('eat');
  beast.react('pleased');
  beast.react('sigh');
  expect(head()).toBe('beast.sigh');
  draw(s, 5);
  expect(head()).toBe('beast.content');
});

it('come o se queja una vez, y luego sigue con lo que hacía', () => {
  const s = see();
  draw(s);
  beast.react('eat');
  expect(draw(s)).toEqual(['beast.eat', 'heart.beat']);
  // Something new cuts it.
  beast.react('pain');
  expect(draw(s)).toEqual(['beast.pain', 'heart.beat']);
  expect(draw(s, 2)).toContain('beast.walk');
  expect(draw(s)).toEqual(['beast.walk', 'heart.beat']);
});

it('su cabeza va con sus pasos: si no anda, no se mueve', () => {
  const s = see();
  const at = (progress: number): number => {
    draw({ ...s, progress });
    return frameOf('beast.walk');
  };
  /** Of the journey, one step. */
  const step = 0.5 / stepsAt({ a: { ...s, progress: 0.5 }, b: { ...s, progress: 0.5 }, t: 1 });
  expect(at(0)).toBe(at(0));
  expect(at(step * 0.6)).not.toBe(at(0));
  expect(at(step * 2.01)).toBe(at(step * 0.01));
});

it('al morir, su cabeza baja una vez y se queda abajo', () => {
  const lost = see({ phase: Phase.Lost });
  draw(see());
  draw(lost);
  const first = frameOf('beast.die');
  draw(lost, 5);
  const last = frameOf('beast.die');
  draw(lost, 5);
  expect([first, frameOf('beast.die')]).toEqual([0, last]);
  const { layers, timeline } = packed.get('beast.die')!;
  expect(last).toBeGreaterThanOrEqual(layers.body!.length - 3);
  expect(timeline.loop).toBe(false);
});

it('con prisa, la luz del corazón late con él', () => {
  const lit: number[] = [];
  Object.assign(scene.lights, {
    add: (_x: number, _y: number, light: unknown, bright: number) => light === heart.light && lit.push(bright),
  });
  for (const haste of [0, 60]) {
    const s = see({ haste });
    swallow(s);
    lit.length = 0;
    const from = scene.time;
    draw(s);
    draw(s, 0.3);
    const beat = haste ? RACE : BEAT;
    expect(lit).toHaveLength(2);
    lit.splice(0).forEach((bright, i) => expect(bright).toBeCloseTo(heartbeat(from + [0.1, 0.4][i], beat), 9));
  }
});

it('la luz del corazón crece cuando late', () => {
  for (const [clip, beat] of [
    ['heart.beat', BEAT],
    ['heart.race', RACE],
  ] as const) {
    const { timeline } = packed.get(clip)!;
    expect(lengthOf(timeline)).toBe(beat);
    const lights = Array.from({ length: beat }, (_, tick) => heartbeat(tick / TICK_RATE, beat));
    const brightest = lights.indexOf(Math.max(...lights));
    expect(frameAt(timeline, brightest)).toBe(2);
  }
});

it('el fuego de su boca y las chispas de su nariz alumbran mientras se ven', () => {
  const { timeline } = packed.get('beast.eatChili')!;
  // Between those two frames there is fire.
  expect([timeline.ends[5], timeline.ends[9]]).toEqual([BREATH.from, BREATH.to]);
  const lit: unknown[] = [];
  Object.assign(scene.lights, { add: (_x: number, _y: number, light: unknown) => lit.push(light) });
  const seen = (s: Snapshot, tick: number, reaction: Reaction = 'eatChili'): boolean[] => {
    draw(s, 5);
    beast.react(reaction);
    lit.length = 0;
    draw(s, (tick + 0.5) / TICK_RATE);
    return [lit.includes(BREATH.light), lit.includes(SPARKS)];
  };
  const [still, runs] = [see(), see({ haste: 60 })];
  expect([BREATH.from - 1, BREATH.from, BREATH.to - 1, BREATH.to].map((tick) => seen(still, tick))).toEqual([
    [false, false],
    [true, false],
    [true, false],
    [false, false],
  ]);
  expect(seen(runs, BREATH.from)).toEqual([true, false]);
  expect(seen(runs, BREATH.to)).toEqual([false, true]);
  expect(seen(runs, BREATH.from - 1)).toEqual([false, false]);
  expect(seen(runs, BREATH.to, 'eatPumpkin')).toEqual([false, false]);
  draw(runs, 5);
  expect(lit).toContain(SPARKS);
  // Nothing else that it eats burns.
  expect(seen(still, BREATH.from, 'eatPumpkin')).toEqual([false, false]);
});

it('lo que se le da llega a su boca cuando la cierra', () => {
  for (const crop of Object.values(Crop)) {
    const sent: { name: string; lands: number; height: number; top: number; life: number }[] = [];
    const fx = {
      add(name: string, x: number, y: number, { vx, vy, g, life }: Record<'vx' | 'vy' | 'g' | 'life', number>) {
        const height = (t: number): number => y + vy * t + (g * t * t) / 2;
        sent.push({ name, lands: x + vx * life, height: height(life), top: height(life / 2), life });
      },
    };
    const feed = cardOf({ type: Ev.Feed, x: MOUTH.x, y: 0, a: crop, target: 0 });
    feed.show!(fx as unknown as Fx, 0, 0, crop);
    const [{ name, lands, height, top, life }] = sent;
    expect(name).toBe(CROP_CARDS[crop].pickup.lie.clip);
    // Its jaw shuts in the third frame.
    expect(life * TICK_RATE).toBeCloseTo(packed.get(BEAST_GESTURES[feed.beast!].clip)!.timeline.ends[1], 0);
    expect(lands).toBeGreaterThan(ARENA_RX + 90);
    expect(lands).toBeLessThan(ARENA_RX + 130);
    // Over the shell, and down to its lips.
    expect(top).toBeLessThan(-10);
    expect(Math.abs(height)).toBeLessThan(10);
  }
});

it('cambia cuando la pantalla llega, no antes', () => {
  const [a, b] = [see(), { ...see({ food: 0 }), tick: 2 }];
  const at = (t: number): string[] => {
    asked = [];
    beast.draw(0.1, moment(a, b, t), FRAME);
    return [...new Set(asked)];
  };
  expect([at(0.5), at(1)]).toEqual([
    ['beast.walk', 'heart.beat'],
    ['beast.stop', 'heart.beat'],
  ]);
});

it('con prisa levanta polvo a cada paso, y sin ella no', () => {
  const step = 0.5 / stepsAt({ a: { ...see(), progress: 0.5 }, b: { ...see(), progress: 0.5 }, t: 1 });
  let drawn = false;
  const walk = (s: Snapshot): number => {
    let clouds = 0;
    drawn = false;
    swallow(s);
    for (const steps of [0, 0.4, 0.9, 1.1, 1.6, 2.1]) {
      draw({ ...s, progress: steps * step });
      clouds += asked.filter((name) => name === DUST.clip).length;
      const dust = packed.get(DUST.clip)!.layers.body!.map((frame) => frame!.texture);
      const seen = (scene.layers.bodies.children as Sprite[]).filter((s) => s.visible && dust.includes(s.texture));
      drawn ||= seen.length > 0;
      // Under the feet that have just touched the ground, and not under the ones that leave it.
      for (const { x } of seen) expect(Math.min(...[204, -152].map((foot) => Math.abs(x - foot)))).toBeLessThan(12);
    }
    return clouds;
  };
  expect([walk(see()), drawn]).toEqual([0, false]);
  // Two of its feet each time.
  expect([walk(see({ haste: 60 })), drawn]).toEqual([4, true]);
});

it('en el aire la pata avanza, y apoyada se queda donde pisa', () => {
  const { leg: texture } = scene.assets;
  const legs = scene.layers.land.children.filter((s) => (s as Sprite).texture === texture);
  const s = see();
  const step = 0.5 / stepsAt({ a: { ...s, progress: 0.5 }, b: { ...s, progress: 0.5 }, t: 1 });
  /** Where each foot is, and how far the land has gone by. */
  const at = (steps: number): { x: number; y: number; land: number }[] => {
    draw({ ...s, progress: steps * step });
    return legs.map(({ x, y }) => ({ x, y, land: ground.tilePosition.x }));
  };
  // Two and two, crossed. They land at each whole step, which is when it sounds.
  for (const [whole, inTheAir, onTheGround] of [
    [0, [0, 3], [1, 2]],
    [1, [1, 2], [0, 3]],
    [2, [0, 3], [1, 2]],
  ] as const) {
    const seen = Array.from({ length: 21 }, (_, i) => at(whole + 0.001 + i * 0.0499));
    for (const foot of inTheAir) {
      const path = seen.map((feet) => feet[foot]);
      const xs = path.map(({ x }) => x);
      expect(xs).toEqual(xs.toSorted((a, b) => a - b));
      expect(xs[20] - xs[0]).toBeGreaterThan(40);
      expect(path[10].y).toBeLessThan(path[0].y);
      expect(path[20].y).toBe(path[0].y);
    }
    for (const foot of onTheGround) {
      const path = seen.map((feet) => feet[foot]);
      expect(new Set(path.map(({ y }) => y)).size).toBe(1);
      // It goes with the land, but in whole pixels.
      const slips = path.map(({ x, land }) => x - land);
      expect(Math.max(...slips) - Math.min(...slips)).toBeLessThanOrEqual(1.001);
    }
  }
});

it('las patas se mueven con lo que anda, y paradas no', () => {
  const { leg: texture } = scene.assets;
  const leg = scene.layers.land.children.find((s) => (s as Sprite).texture === texture)!;
  const place = (s: Snapshot | null): number => (draw(s), leg.x);
  const still = see({ food: 0 });
  expect(place(still)).toBe(place(still));
  expect(place({ ...still, progress: 0.1 })).not.toBe(place(still));
  expect(place(null)).not.toBe(place(null));
});

it('las rocas del paso llegan con el terreno, y su puerta se enciende al amanecer', () => {
  const rocks = (): number[] => {
    const kinds = new Set(packed.get(PASS_CLIPS.crag)!.layers.body!.map((frame) => frame!.texture));
    const shown = (beast.mountains.children as Sprite[]).filter((s) => s.visible && kinds.has(s.texture));
    return shown.map(({ x }) => x);
  };
  const at = (part: number, change: object = {}): Snapshot => see({ distance: BEAST.journey * part, ...change });
  expect(draw(at(0.3))).not.toContain(PASS_CLIPS.gate);
  expect(rocks()).toEqual([]);
  // The land takes them back as it goes.
  draw(at(0.99));
  const [before, land] = [Math.min(...rocks()), ground.tilePosition.x];
  draw(at(0.992));
  expect(Math.min(...rocks()) - before).toBeCloseTo(ground.tilePosition.x - land);

  expect(draw(at(1, { leg: Leg.Pass }))).toEqual([PASS_CLIPS.gate, 'beast.wait', 'heart.beat']);
  const night = { leg: Leg.LastNight, night: true };
  expect(draw(at(1, night))).toEqual([PASS_CLIPS.gate, PASS_CLIPS.eyes.clip, 'beast.brace', 'heart.beat']);
  const won = at(1, { ...night, phase: Phase.Won });
  expect(draw(won)).toContain(PASS_CLIPS.gate);
  const seen = draw(won, SUNRISE.from);
  expect(seen).toContain(PASS_CLIPS.lit);
  expect(seen).not.toContain(PASS_CLIPS.eyes.clip);
  // It has looked at the sun: it goes on, and the rocks stay behind.
  const waits = Math.min(...rocks());
  draw(won, 3);
  expect(Math.min(...rocks())).toBeLessThan(waits);
  expect(draw(won)).toContain('beast.content');
  // Another game is somewhere else.
  expect(draw(at(0))).not.toContain(PASS_CLIPS.gate);
  expect(rocks()).toEqual([]);
});
