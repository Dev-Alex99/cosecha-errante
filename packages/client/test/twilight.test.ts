import { Container, Sprite, Texture, TextureSource } from 'pixi.js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ARENA_RX, ARENA_RY, DAY_TICKS, Leg, Phase, TICK_RATE, type Snapshot } from '@ce/shared';
import { RX, RY } from '../src/art/land.ts';
import { RAMPS, SIGNS, colour } from '../src/art/palette.ts';
import type { BiomeCard } from '../src/entities/biomes/biome.ts';
import { ice } from '../src/entities/biomes/ice.ts';
import { volcano } from '../src/entities/biomes/volcano.ts';
import { forest } from '../src/entities/biomes/forest.ts';
import { FLOWERS } from '../src/entities/land.ts';
import { DANDELION, DAWN, DUSK, EYES } from '../src/entities/twilight.ts';
import { GLOW } from '../src/render/figure.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Twilight } from '../src/render/twilight.ts';
import { packedClips } from './packed.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const FRAME = 1 / 60;

let titled: number;
/** How wide each row is that the aurora leaves without light. */
const cleared: number[] = [];
/** The colours of all that is painted. */
const stops: string[] = [];
beforeEach(() => {
  titled = 0;
  cleared.length = 0;
  stops.length = 0;
  const grad = { addColorStop: (_at: number, color: string) => void stops.push(color) };
  const pen = {
    createLinearGradient: () => grad,
    fillRect: () => {},
    clearRect: (_x: number, _y: number, wide: number) => void cleared.push(wide),
  };
  vi.stubGlobal('document', {
    createElement: () => ({ getContext: () => pen }),
    querySelector: () => ({ animate: () => (titled += 1) }),
  });
  vi.spyOn(Texture, 'from').mockImplementation(() => new Texture());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

type Now = Partial<Pick<Snapshot, 'night' | 'clock' | 'leg' | 'phase' | 'enemies'>>;

/** The road, with whoever stands on it. */
function road({ calm = false, place = forest as Pick<BiomeCard, 'turn' | 'bright'> } = {}) {
  const layers = new Layers(),
    raised: { name: string; x: number; y: number; tint?: number }[] = [];
  const suns: number[] = [];
  let rays: Container | null = null,
    land = place;
  const scene = {
    layers,
    calm,
    time: 0,
    assets: { sprite: () => Texture.WHITE, clip: (name: string) => clips.get(name)! },
    lights: { dark: 1, add: (x: number) => void suns.push(x), shine: (what: Container) => void (rays = what) },
    fx: {
      add: (name: string, x: number, y: number, { tint }: { tint?: number }) => void raised.push({ name, x, y, tint }),
    },
  } as unknown as Scene;
  const farmer = new Sprite(new Texture({ source: new TextureSource({ width: 16, height: 24 }) }));
  layers.crowd.add(farmer, 0);
  const twilight = new Twilight(scene);
  const shining = () => layers.emit.children.filter(({ visible }) => visible);
  const waits = (x: number, y: number) => EYES.places.some((one) => one.x === x && one.y === y);
  const seen = () => ({
    dark: 0,
    line: rays!.visible ? rays!.x : null,
    light: rays!.alpha,
    gold: layers.veil.children[0].visible ? (layers.veil.children[0] as Sprite).tint : 0xffffff,
    curtain: layers.halos.children[0].visible,
    shadow: (layers.shadows.children[0] as Container).children[0] as Sprite | undefined,
    flowers: [
      ...new Set(
        shining()
          .filter(({ x, y }) => !waits(x, y))
          .map(({ x }) => x),
      ),
    ],
    eyes: shining().filter(({ x, y }) => waits(x, y)).length,
  });
  /** What each frame of those seconds is like. */
  const play = (seconds: number, now: Now, frame: Partial<FrameData> = {}) => {
    const b = { night: false, clock: 0.3, leg: Leg.Road, phase: Phase.Playing, enemies: new Map(), tick: 9, ...now };
    const f = { a: b, b, t: 1, anew: false, ...frame } as FrameData;
    return Array.from({ length: Math.round(seconds / FRAME) }, () => {
      scene.time += FRAME;
      const dark = twilight.step(FRAME, f, b.night ? 1 : 0);
      twilight.draw(FRAME, b as unknown as Snapshot, land, -300, -180, 600, 360);
      return { ...seen(), dark };
    });
  };
  const go = (to: typeof place): void => void (land = to);
  return { play, go, raised, suns, layers, farmer };
}
/** The clock of the day, those seconds before the night. */
const before = (seconds: number): number => 1 - (seconds * TICK_RATE) / DAY_TICKS;

it('en los últimos segundos del día la luz se dora y las sombras se alargan', () => {
  const { play, layers } = road();
  expect(play(0.1, { clock: before(DUSK.evening + 1) })[0]).toMatchObject({ gold: 0xffffff, shadow: undefined });
  const long = (left: number) => {
    const { gold, shadow } = play(0.1, { clock: before(left) })[0];
    expect(shadow!.visible).toBe(true);
    // The sun is behind the beast, so they go ahead.
    expect(shadow!.skew.x).toBeLessThan(0);
    return { gold: gold & 255, long: shadow!.scale.y };
  };
  const [soon, last] = [long(7), long(1)];
  expect(last.gold).toBeLessThan(soon.gold);
  expect(last.long).toBeGreaterThan(soon.long * 1.5);
  // All that is on the screen is gold, wherever whoever plays is.
  const { x, y, width, height } = layers.veil.children[0] as Sprite;
  expect([x, y, width, height]).toEqual([-300, -180, 600, 360]);
});

it.each([false, true])(
  'el dorado no se apaga mientras la pantalla va hacia la noche; con menos movimiento: %s',
  (calm) => {
    const { play } = road({ calm });
    const last = { night: false, clock: before(0.1), leg: Leg.Road, phase: Phase.Playing, enemies: new Map(), tick: 8 };
    const [{ gold }] = play(0.1, { clock: before(0.1) });
    for (const t of [0, 0.3, 0.6, 0.9]) {
      const [frame] = play(FRAME, { night: true, clock: 0 }, { a: last as unknown as Snapshot, t });
      expect((frame.gold & 255) - (gold & 255)).toBeLessThan(12);
      expect(frame.shadow?.visible ?? false).toBe(!calm);
    }
  },
);

it('el borde de la noche y el del día no son rojos: en el suelo, el rojo es un golpe que va a caer', () => {
  road();
  const colored = stops.filter((color) => color !== '#000');
  expect(new Set(colored).size).toBeGreaterThan(4);
  const redOf = (color: string): number => {
    const [red, green, blue] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));
    return red / Math.max(green, blue);
  };
  for (const color of colored) expect(redOf(color)).toBeLessThan(redOf(SIGNS.danger) * 0.7);
});

it('la noche entra por la cabeza y llega a la cola, y la bestia se queda mirando a quien espera fuera', () => {
  const { play, raised } = road();
  play(0.1, { clock: before(0.1) });
  const falls = play(DUSK.crosses + 2, { night: true });
  const lines = falls.flatMap(({ line }) => line ?? []);
  expect(lines.length * FRAME).toBeCloseTo(DUSK.crosses, 1);
  expect(lines).toEqual(lines.toSorted((a, b) => b - a));
  expect([lines[0] > ARENA_RX, lines.at(-1)! < -ARENA_RX]).toEqual([true, true]);
  // Nothing of it changes how dark it is.
  expect(falls.every(({ dark }) => dark === 1)).toBe(true);
  expect(falls.at(-1)).toMatchObject({ gold: 0xffffff, line: null, eyes: EYES.places.length });
  expect(falls[0].eyes).toBe(0);
  for (const { x, y } of raised) expect(Math.hypot(x / ARENA_RX, y / ARENA_RY)).toBeLessThan(1);
  expect(titled).toBe(0);
  // They go away with the night.
  expect(play(1, {}).at(-1)!.eyes).toBe(0);
});

it('la línea de la noche no aparece de golpe: tiñe todo lo que tiene delante', () => {
  const { play } = road();
  play(0.1, { clock: before(0.1) });
  const lights = play(0.5, { night: true }).map(({ light }) => light);
  expect(lights[0]).toBeLessThan(0.15);
  for (let i = 1; i < lights.length; i++) expect(Math.abs(lights[i] - lights[i - 1])).toBeLessThan(0.1);
  expect(Math.max(...lights)).toBeGreaterThan(0.85);
});

it('quien espera fuera nunca está sobre el caparazón, tampoco en su borde', () => {
  for (const { x, y } of EYES.places) expect(Math.hypot(x / RX, y / RY)).toBeGreaterThan(1.1);
  expect(EYES.places.length).toBeLessThanOrEqual(3);
});

it('la luz vuelve por donde se fue, abre los dientes de león a su paso y no quedan', () => {
  const { play, raised } = road();
  play(1, { night: true });
  const rises = play(DAWN.crosses * 2 + 8, {});
  // The night goes on for a moment, so that there is something to push away.
  expect(rises.findIndex(({ dark }) => dark === 0) * FRAME).toBeCloseTo(DAWN.holds, 1);
  expect(titled).toBe(1);
  const first = rises.find(({ flowers }) => flowers.length > 0)!;
  for (const x of first.flowers) expect(x).toBeGreaterThan(ARENA_RX * 0.6);
  const most = Math.max(...rises.map(({ flowers }) => flowers.length));
  expect(most).toBeGreaterThan(8);
  expect(rises.at(-1)).toMatchObject({ flowers: [], line: null });
  // That of the evening does not come back: over the snow it hides who is left.
  expect(rises.every(({ gold }) => gold === 0xffffff)).toBe(true);
  expect(raised.length).toBeGreaterThan(most * DANDELION.seeds);
  // Those of a content beast are others.
  expect(FLOWERS.flat().map(({ clip }) => clip as string)).not.toContain(DANDELION.clip);
});

it('a quien queda al amanecer la luz le arranca un jirón, una vez, y ahí sigue', () => {
  const { play, raised } = road({ place: { bright: false, turn: { gold: 0xffffff, curtain: null, spark: () => {} } } });
  const enemies = new Map([[1, { id: 1, x: 40, y: 30 }]]) as unknown as Snapshot['enemies'];
  // The night takes nothing from them.
  play(0.1, { enemies });
  play(DUSK.crosses, { night: true, enemies });
  expect(raised).toEqual([]);
  play(DAWN.crosses, { enemies });
  const torn = () => raised.filter(({ x, tint }) => Math.abs(x - 40) < 7 && tint !== colour(RAMPS.linen[4])).length;
  const once = torn();
  expect(once).toBeGreaterThan(5);
  play(1, { enemies });
  expect(torn()).toBe(once);
  expect(enemies.size).toBe(1);
});

it('en el hielo la noche trae la aurora, y en el volcán la ceniza prende y se apaga', () => {
  const cold = road({ place: ice });
  cold.play(1, {});
  // Behind the edge of the night, and around the shell: over the floor, some people would not see who comes.
  expect(cold.play(DUSK.crosses * 0.3, { night: true }).at(-1)!.curtain).toBe(false);
  expect(cold.play(DUSK.crosses * 0.6, { night: true }).at(-1)!.curtain).toBe(true);
  expect(Math.max(...cleared) * 2).toBeGreaterThan(2 * ARENA_RX);
  expect(cleared.length * 2).toBeGreaterThan(2 * ARENA_RY);
  expect(cold.play(DUSK.crosses * 2, { night: true }).at(-1)!.curtain).toBe(false);
  const hot = road({ place: volcano });
  hot.play(0.1, {});
  expect(hot.play(1, { night: true }).at(-1)!.curtain).toBe(false);
  expect(new Set(hot.raised.map(({ name }) => name))).toEqual(new Set(['volcano.ember']));
  hot.raised.length = 0;
  hot.play(1.5, {});
  expect(hot.raised.map(({ name }) => name)).not.toContain('volcano.ember');
});

it('la última luz se va antes de la nieve, donde no dejaría ver a quien llega', () => {
  const half = (place: BiomeCard) => {
    const { play } = road({ place });
    play(0.1, {});
    return play(DUSK.crosses / 2, { night: true }).at(-1)!.light;
  };
  expect(half(forest)).toBeGreaterThan(0.5);
  expect(half(ice)).toBeLessThan(half(forest) - 0.2);
});

it('quien ha pedido menos movimiento solo ve cambiar la luz', () => {
  const { play, raised, layers } = road({ calm: true, place: ice });
  const evening = play(0.1, { clock: before(1) })[0];
  expect(evening.gold).not.toBe(0xffffff);
  const all = [evening, ...play(4, { night: true }), ...play(6, {})];
  for (const { line, curtain, flowers, eyes } of all)
    expect([line, curtain, flowers, eyes]).toEqual([null, false, [], 0]);
  // Nobody has ever had a shadow.
  expect((layers.shadows.children[0] as Container).children).toEqual([]);
  expect([raised, titled]).toEqual([[], 0]);
});

it.each([
  ['en el pueblo', { leg: Leg.Village }, {}],
  ['en el paso', { leg: Leg.Pass }, {}],
  ['en la última noche', { leg: Leg.LastNight }, {}],
  ['cuando la partida ha acabado', { phase: Phase.Lost }, {}],
  ['si nadie estaba mirando', {}, { anew: true }],
])('no pasa nada de esto %s', (_, now, frame) => {
  const { play, raised } = road();
  play(0.1, { ...now, clock: before(1) }, frame);
  const all = [...play(1, { ...now, night: true }, frame), ...play(1, now, frame)];
  for (const { line, gold, flowers } of all) expect([line, gold, flowers]).toEqual([null, 0xffffff, []]);
  expect(all.at(-1)!.dark).toBe(0);
  expect([raised, titled]).toEqual([[], 0]);
});

it('el sol se pone por la cola y sale por la cabeza', () => {
  const { play, suns, layers, farmer } = road();
  farmer.position.set(20, 30);
  play(0.1, {});
  play(0.5, { night: true });
  expect(suns.length).toBeGreaterThan(20);
  expect(Math.max(...suns)).toBeLessThan(-ARENA_RX);
  suns.length = 0;
  play(DUSK.crosses, { night: true });
  suns.length = 0;
  const cast = () => (layers.shadows.children[0] as Container).children.filter(({ visible }) => visible) as Sprite[];
  // Until the light gets there, there are no shadows, and then they go backwards and shorten.
  play(0.1, {});
  expect([suns.length > 4, Math.min(...suns) > ARENA_RX, cast()]).toEqual([true, true, []]);
  play(DAWN.crosses, {});
  const [{ x, y, texture, skew, scale }] = cast();
  expect([x, y, texture === farmer.texture, skew.x > 0]).toEqual([20, 30, true, true]);
  const before = scale.y;
  play(1, {});
  expect(cast()[0].scale.y).toBeLessThan(before);
  play(DAWN.shadows, {});
  expect(cast()).toEqual([]);
});

it('solo tiene sombra lo que está en pie y se ve', () => {
  const { play, layers, farmer } = road();
  const more = [new Sprite(Texture.WHITE), new Sprite(Texture.WHITE), new Sprite(Texture.WHITE)];
  more.forEach((sprite, i) => layers.crowd.add(sprite, i === 0 ? 1 : 0));
  more[1].visible = false;
  more[2].label = GLOW;
  play(0.1, { clock: before(1) });
  const cast = (layers.shadows.children[0] as Container).children as Sprite[];
  expect(cast.map(({ texture }) => texture)).toEqual([farmer.texture]);
});

it('si el viaje deja el camino a mitad, no queda nada, y al volver no se repite', () => {
  const { play } = road({ place: ice });
  play(1, {});
  const half = play(DUSK.crosses * 0.9, { night: true }).at(-1)!;
  expect([half.line !== null, half.curtain]).toEqual([true, true]);
  const gone = { line: null, curtain: false, eyes: 0, gold: 0xffffff };
  expect(play(0.1, { night: true, leg: Leg.Pass }).at(-1)).toMatchObject(gone);
  expect(play(0.1, { night: true }).at(-1)).toMatchObject({ line: null, curtain: false });
});

it('si llega al paso con la última luz, el dorado y las sombras se van poco a poco, y a quien no miraba no se le cuenta', () => {
  const { play } = road();
  const evening = { clock: before(0.5) };
  const [{ gold, shadow }] = play(0.1, evening);
  const long = shadow!.scale.y;
  const leaves = play(0.6, { ...evening, leg: Leg.Pass });
  const blues = leaves.map((frame) => frame.gold & 255);
  expect(blues).toEqual(blues.toSorted((a, b) => a - b));
  expect(blues[0] - (gold & 255)).toBeLessThan(12);
  expect(new Set(blues).size).toBeGreaterThan(15);
  expect(blues.at(-1)).toBe(255);
  expect([long > 1, shadow!.visible]).toEqual([true, false]);
  play(0.1, evening);
  expect(play(FRAME, { leg: Leg.Pass }, { anew: true })[0].gold).toBe(0xffffff);
});

it('la aurora se pinta poco a poco al llegar al hielo, y se suelta al dejarlo', () => {
  const { play, go, layers } = road();
  play(1, {});
  expect(cleared).toEqual([]);
  go(ice);
  const rows: number[] = [];
  for (let i = 0; i < 60; i++) {
    const had = cleared.length;
    play(FRAME, {});
    rows.push(cleared.length - had);
  }
  // Long before any night, and in no frame much of it.
  expect(rows.at(-1)).toBe(0);
  expect(cleared.length).toBeGreaterThan(ARENA_RY);
  expect(Math.max(...rows)).toBeLessThan(cleared.length / 8);
  const { texture } = layers.halos.children[0] as Sprite;
  go(forest);
  play(FRAME, {});
  expect(texture.destroyed).toBe(true);
});

it('los ojos se abren de uno en uno, y al amanecer se cierran antes de irse', () => {
  const { play } = road();
  play(0.1, {});
  const counts = new Set(play(DUSK.crosses + 2, { night: true }).map(({ eyes }) => eyes));
  expect([...counts]).toEqual([0, 1, 2, 3]);
  expect(play(0.1, {}).at(-1)!.eyes).toBe(3);
  expect(play(1, {}).at(-1)!.eyes).toBe(0);
});

it('quien entra de noche ya encuentra a quien espera fuera', () => {
  const { play } = road();
  play(0.1, { night: true }, { anew: true });
  expect(play(0.1, { night: true }).at(-1)).toMatchObject({ line: null, eyes: EYES.places.length });
});
