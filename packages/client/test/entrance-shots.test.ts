import { Sprite, Texture, TextureSource, type Container } from 'pixi.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RAMPS } from '../src/art/palette.ts';
import { clipsOf, type Assets, type ClipArt } from '../src/art/atlas.ts';
import { LEGS, LIES, NECK, STANDS } from '../src/entrance/poise.ts';
import { CUTS, MOMENTS, shotAt } from '../src/entrance/script.ts';
import { Side } from '../src/entrance/side.ts';
import { Figure } from '../src/render/figure.ts';
import { PACKED } from './packed.ts';

/** Every drawing, each pack in a picture of its own: that is how it is known which one is seen. */
const clips = new Map<string, ClipArt>(
  Object.values(PACKED).flatMap((written) => [...clipsOf(new TextureSource({ width: 2048, height: 2048 }), written)]),
);
const PX = new Texture({ source: new TextureSource({ width: 4, height: 4 }) });
const assets = { sprite: () => PX, clip: (name: string) => clips.get(name)! } as unknown as Assets;
const pictures = [...clips].flatMap(([name, { layers }]) =>
  Object.values(layers).flatMap((frames) =>
    frames.flatMap((frame) => (frame ? [{ name, texture: frame.texture }] : [])),
  ),
);
/** The clips where that is, whole or a slice of it. The same picture can be in more than one. */
function namesOf({ source, frame }: Texture): string[] {
  return pictures.flatMap(({ name, texture }) => {
    const { x, y, width, height } = texture.frame;
    const isIn =
      texture.source === source &&
      frame.x >= x &&
      frame.y >= y &&
      frame.x + frame.width <= x + width &&
      frame.y + frame.height <= y + height;
    return isIn ? [name] : [];
  });
}

const RED = Number.parseInt(RAMPS.lava[2].slice(1), 16);

let side: Side;
beforeEach(() => {
  side = new Side(assets, false);
});
afterEach(() => vi.restoreAllMocks());
interface Seen {
  names: string[];
  x: number;
  y: number;
  tint: number;
}
function shown(at: Container, out: Seen[] = []): Seen[] {
  if (!at.visible) return out;
  if (at instanceof Sprite && at.texture !== PX && at.texture !== Texture.EMPTY) {
    const { x, y, tint } = at;
    out.push({ names: namesOf(at.texture), x, y, tint });
  }
  for (const child of at.children) shown(child, out);
  return out;
}
/** How many things there are of the colour of the sun of the volcano. */
const lights = (one: Container): number =>
  one.visible
    ? one.children.reduce((sum, child) => sum + lights(child), Number(one instanceof Sprite && one.tint === RED))
    : 0;
/** What is seen at that moment, of the clips whose name starts like that. */
function at(time: number, name = ''): Seen[] {
  side.draw(shotAt(time), time, 1280, 720);
  return shown(side.root).filter(({ names }) => names.some((one) => one.startsWith(name)));
}
const has = (time: number, name: string): boolean => at(time, name).length > 0;

const { opens, flies, heaves, slams, stands, calls } = MOMENTS;
/** One moment of each land. */
const LANDS = [
  ['forest', 'sleeper.wood'],
  ['fire', 'sleeper.fire'],
  ['ice', 'sleeper.ice'],
] as const;
const inLand = (land: 'forest' | 'fire' | 'ice'): number => CUTS[land] + 0.8;

describe('lo que se ve de la bestia de lado', () => {
  it('dormida es una colina: la hierba la tapa hasta que se levanta, y andando ya no queda', () => {
    for (const hides of ['colossus.slope', 'colossus.mound']) {
      const pieces = [CUTS.hill + 0.5, calls, inLand('forest')].map((time) => at(time, hides).length);
      // It comes off in thin slices. Of each drawing, only its foot stays on the ground, around where it was.
      expect(pieces[0]).toBeGreaterThan(15);
      expect([hides, ...pieces.slice(1)]).toEqual([hides, 1, 0]);
    }
    for (const time of [CUTS.hill + 0.5, stands + 1, inLand('ice')]) expect(has(time, 'colossus.shell')).toBe(true);
  });

  it('su cabeza duerme, hace fuerza, descansa, llama desde el principio y anda', () => {
    // All its gestures are made of the same pieces, so what tells them apart is which one it is asked for.
    const drawn = vi.spyOn(Figure.prototype, 'draw');
    const names = new Map([...clips].map(([name, art]) => [art, name]));
    const headAt = (time: number): [string, number] => {
      drawn.mockClear();
      side.draw(shotAt(time), time, 1280, 720);
      const [one] = drawn.mock.calls.flatMap(([art, frame]): [string, number][] => {
        const name = names.get(art)!;
        return name.startsWith('beast.') ? [[name, frame]] : [];
      });
      return one;
    };
    const gestures = [opens - 0.2, opens + 0.1, stands - 1.1, stands, calls - 0.1, calls, inLand('fire')];
    expect(gestures.map((time) => headAt(time)[0])).toEqual([
      'beast.doze',
      'beast.brace',
      'beast.brace',
      'beast.rest',
      'beast.rest',
      'beast.go',
      'beast.walk',
    ]);
    /** The frames of that gesture that are seen in that second. */
    const moves = (from: number): number =>
      new Set(Array.from({ length: 10 }, (_, i) => headAt(from + i / 10)[1])).size;
    expect(headAt(calls)[1]).toBe(0);
    for (const from of [opens, calls, inLand('forest')]) expect(moves(from)).toBeGreaterThan(1);
    // It calls only once.
    expect(headAt(CUTS.forest - 0.05)[0]).toBe('beast.rest');
  });

  it('se levanta lo que mide de tumbada a de pie, y todo lo que lleva encima sube con ella', () => {
    const heart = (time: number): number => at(time, 'heart.beat')[0].y;
    // There is some of its curve in between: it does not get up all of it by the same.
    expect(heart(CUTS.hill) - heart(stands + 0.5)).toBe(STANDS - LIES);
    const [before, after] = [at(CUTS.hill, 'corn.'), at(stands + 0.5, 'corn.')];
    expect(before.length).toBeGreaterThan(3);
    expect(after.map(({ x }) => x)).toEqual(before.map(({ x }) => x));
    expect(after.every(({ y }, i) => y < before[i].y)).toBe(true);
    for (const grows of ['pumpkin.', 'chili.', 'land.lit']) expect([grows, has(stands, grows)]).toEqual([grows, true]);
  });

  it('tiene cuatro patas, enterradas mientras duerme y en el suelo cuando está de pie, las de lejos más oscuras', () => {
    const legs = (time: number): Seen[] => at(time, 'limb.');
    expect(legs(CUTS.hill).every(({ y }) => y > 20)).toBe(true);
    const up = legs(stands + 1);
    expect(up).toHaveLength(LEGS.length);
    expect(up.map(({ y }) => y).toSorted((a, b) => a - b)).toEqual([-7, -7, 0, 0]);
    expect(up.filter(({ tint }) => tint !== 0xffffff).map(({ y }) => y)).toEqual([-7, -7]);
    // On its way they are not where they were.
    const [one, other] = [0, 0.5].map((later) => legs(inLand('forest') + later).map(({ x }) => x));
    expect(other).not.toEqual(one);
  });

  it('encima viven tres: se agarran mientras se levanta, lo celebran y siguen con lo suyo', () => {
    /** How many are wearing something that only that clip has: they share their legs. */
    const people = (time: number, clip: string): number =>
      new Set(
        at(time, clip)
          .filter(({ names }) => names.every((name) => name.startsWith(clip)))
          .map(({ x }) => x),
      ).size;
    expect(people(CUTS.hill, 'player.rest')).toBe(3);
    for (const time of [heaves + 0.1, slams, stands + 0.4]) expect(people(time, 'farmhand.holds')).toBe(3);
    expect(people(calls + 1, 'player.cheer')).toBe(3);
    expect(people(inLand('forest'), 'player.cheer')).toBe(0);
    // Each one with their colour.
    const colours = at(CUTS.hill, 'player.rest').map(({ tint }) => tint);
    for (const colour of [0xf2a33c, 0x5fa9d3, 0xe893ad]) expect(colours).toContain(colour);
  });

  it('salta tierra mientras se levanta y con la llamada, y nunca antes ni andando', () => {
    const clods = (time: number): number => at(time, 'earth.clod').length;
    expect([clods(CUTS.hill), clods(heaves - 0.1), clods(inLand('fire'))]).toEqual([0, 0, 0]);
    for (const time of [slams + 0.15, stands - 0.4, calls + 0.5]) expect(clods(time)).toBeGreaterThan(5);
    // The second of stillness.
    expect(clods(calls - 0.05)).toBe(0);
    // It raises dust where it falls, and at each step.
    const dusty = (from: number): boolean =>
      Array.from({ length: 10 }, (_, i) => from + i / 10).some((time) => has(time, 'smoke.earth'));
    for (const from of [slams, inLand('forest')]) expect([from, dusty(from)]).toEqual([from, true]);
    expect(has(CUTS.hill, 'smoke.earth')).toBe(false);
  });

  it('los pájaros están posados hasta que abre el ojo, y ya no vuelven', () => {
    expect([has(CUTS.hill, 'bird.perch'), has(CUTS.hill, 'bird.fly')]).toEqual([true, false]);
    // Those of the stone, that is not a stone, go first.
    const perched = at(flies + 0.6, 'bird.perch');
    expect(perched.length).toBeGreaterThan(0);
    expect(perched.every(({ x }) => x < NECK.x)).toBe(true);
    expect([has(heaves + 0.9, 'bird.perch'), has(heaves + 0.9, 'bird.fly')]).toEqual([false, true]);
    expect(has(inLand('forest'), 'bird.')).toBe(false);
  });

  it('cada tierra tiene detrás al que se quedó en ella, y ningún otro', () => {
    for (const [land, sleeps] of LANDS)
      for (const [, other] of LANDS)
        expect([land, other, has(inLand(land), other)]).toEqual([land, other, other === sleeps]);
    for (const [, sleeps] of LANDS) expect(has(stands, sleeps)).toBe(false);
  });

  it('el sol se ve donde se levanta y en el volcán, y el hoyo que deja, solo donde estaba', () => {
    // That of the volcano is only light, without a disc.
    expect([stands, ...LANDS.map(([land]) => inLand(land))].map((time) => has(time, 'sun.disc'))).toEqual([
      true,
      false,
      false,
      false,
    ]);
    const lit = (time: number): number => {
      side.draw(shotAt(time), time, 1280, 720);
      return lights(side.root);
    };
    expect(LANDS.map(([land]) => lit(inLand(land)))).toEqual([0, 1, 0]);
    expect([has(stands, 'colossus.scar'), has(inLand('forest'), 'colossus.scar')]).toEqual([true, false]);
  });

  it('en los cortes entre tierras pasa algo por delante, y en medio de cada una, nada', () => {
    const passes = (time: number): boolean => {
      side.draw(shotAt(time), time, 1280, 720);
      return shown(side.root).length > 0 && side.root.children.at(-1)!.visible;
    };
    expect([CUTS.fire, CUTS.ice].map(passes)).toEqual([true, true]);
    expect(LANDS.map(([land]) => passes(inLand(land)))).toEqual([false, false, false]);
  });

  it('la cámara mira lo que se cuenta: el ojo de cerca, y de pie, entera', () => {
    const { look } = side;
    const close = (time: number): number => {
      at(time);
      return look.close;
    };
    const [hill, eye, leg, up] = [CUTS.hill, opens, slams - 0.2, calls].map(close);
    expect(eye).toBeGreaterThan(leg);
    expect(leg).toBeGreaterThan(hill);
    expect(hill).toBeGreaterThan(up);
    /** Where a point of the world is on the screen, from 0 to 1. */
    const onScreen = (time: number, x: number): number => {
      at(time);
      return side.root.toGlobal({ x, y: 0 }).x / 1280;
    };
    expect(Math.abs(onScreen(opens, NECK.x) - 0.5)).toBeLessThan(0.35);
    for (const x of [-300, NECK.x + 60]) {
      const place = onScreen(calls, x);
      expect([x, place > 0 && place < 1]).toEqual([x, true]);
    }
  });
});
