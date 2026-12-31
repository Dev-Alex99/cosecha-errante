import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Biome } from '../packages/shared/src/index.ts';
import { SIGHT_TONES } from '../packages/client/src/pad/sight.ts';
import { SIGHT_NAMES, distance, labOf, type Rgb } from './luz/color.ts';
import { LIMITS, judge } from './luz/limits.ts';
import { edgeContrast, legibility, litShare, outline, shimmer, stands, type Box } from './luz/measure.ts';
import type { Picture } from './luz/picture.ts';
import { luz, type Lab, type Part } from './luz/run.ts';
import { ringApart } from './luz/wick.ts';
import { sharedBrowser, sharedClient } from './ver/shared.ts';

const WORK = resolve(import.meta.dirname, '../.verify/luz-test');

/** A picture made by hand, of the size of the real ones. */
function draw(color: (x: number, y: number) => Rgb): Picture {
  const [x, y, width, height] = [-320, -180, 640, 360];
  const rgba = new Uint8Array(width * height * 4);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) rgba.set([...color(x + i, y + j), 255], (j * width + i) * 4);
  return { x, y, width, height, rgba };
}
const RED: Rgb = [170, 60, 40],
  GREEN: Rgb = [90, 95, 40],
  NIGHT: Rgb = [20, 30, 40],
  WHITE: Rgb = [250, 250, 250];
const BOX: Box = { x: -50, y: -50, width: 100, height: 100 };

describe('how colours are told apart', () => {
  it('one of the two tones of the sight of a gamepad is far from any floor, whoever looks', () => {
    const parse = (color: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16)) as never;
    const { edge, stroke } = SIGHT_TONES;
    // It is over the night, which does not darken it. What is as far from both as it can be is halfway between them.
    for (const sight of SIGHT_NAMES)
      expect(distance(labOf(parse(edge), sight), labOf(parse(stroke), sight)) / 2).toBeGreaterThan(
        LIMITS.warning.day[sight],
      );
  });

  it('as in the tables of CIELAB', () => {
    expect(labOf(WHITE)[0]).toBeCloseTo(98.27, 1);
    expect(labOf([255, 0, 0]).map(Math.round)).toEqual([53, 80, 67]);
  });

  it('red and green are close only for whoever confuses them', () => {
    const between = (sight: Parameters<typeof labOf>[1]) => distance(labOf(RED, sight), labOf(GREEN, sight));
    expect(between('normal')).toBeGreaterThan(50);
    expect(between('tritanopia')).toBeGreaterThan(50);
    expect(between('protanopia')).toBeLessThan(20);
  });
});

describe('what is measured in a picture', () => {
  const body = { x: 0, y: 3, radius: 7, lift: 0 };
  const disc = (color: Rgb, floor: Rgb): Picture => draw((x, y) => (Math.hypot(x + 0.5, y + 0.5) < 7 ? color : floor));

  it('a red body on green grass is hard to see with protanopia', () => {
    const { normal, protanopia } = legibility(disc(RED, GREEN), [body]);
    expect([normal.hard, normal.of]).toEqual([0, 1]);
    expect(protanopia.hard).toBe(1);
  });

  it('a body the interface covers or that is cut by the edge does not count', () => {
    const hidden = [
      { ...body, y: -170 },
      { ...body, x: -310 },
    ];
    expect(legibility(disc(WHITE, NIGHT), [body, ...hidden]).normal).toMatchObject({ hard: 0, of: 1 });
  });

  it('whoever is on a floor of their colour is only seen by their outline', () => {
    const SNOW: Rgb = [203, 224, 237],
      SKY: Rgb = [170, 215, 245],
      bare = draw(() => SNOW);
    const dressed = (edge: Rgb): Picture =>
      draw((x, y) => {
        const d = Math.hypot(x + 0.5, y + 0.5);
        return d < 9 ? RED : d < 10 ? SKY : d < 11.5 ? edge : SNOW;
      });
    expect(outline(dressed(SNOW), bare, 0, 0).normal).toBeLessThan(15);
    expect(outline(dressed(NIGHT), bare, 0, 0).protanopia).toBeGreaterThan(60);
  });

  it('a warning stands out as much as its best line', () => {
    const ring = (line: Rgb): Picture =>
      draw((x, y) => {
        const d = Math.hypot(x + 0.5, y + 0.5);
        return d > 44 && d < 46 ? line : d > 40 && d <= 44 ? RED : GREEN;
      });
    expect(edgeContrast(ring(RED), 0, 0, 46).protanopia).toBeLessThan(20);
    expect(edgeContrast(ring(WHITE), 0, 0, 46).protanopia).toBeGreaterThan(40);
  });

  it('a stain on the floor is what differs from the floor there, and only between its two edges', () => {
    const stain = { x: 0, y: 0, rx: 40, ry: 20 },
      bare = draw(() => GREEN);
    const picture = draw((x, y) => (Math.hypot((x + 0.5) / 40, (y + 0.5) / 20) < 0.5 ? RED : GREEN));
    const inside = stands(picture, bare, stain, [0, 0.5]);
    expect(inside.normal).toBeGreaterThan(50);
    expect(inside.protanopia).toBeLessThan(20);
    expect(stands(picture, bare, stain, [0.6, 1]).normal).toBe(0);
  });

  it('only what changes and goes back flickers', () => {
    const [a, b] = [draw(() => NIGHT), draw((x) => (x < 0 ? WHITE : NIGHT))];
    expect(shimmer([a, b, a], BOX)).toBe(50);
    expect(shimmer([a, b, b, b], BOX)).toBe(0);
  });

  it('counts the floor that keeps its light', () => {
    const night = draw((x) => (x < -25 ? GREEN : NIGHT));
    expect(
      litShare(
        night,
        draw(() => GREEN),
        BOX,
      ),
    ).toBe(25);
  });
});

it('the wasps are judged at their worst moment, once the night has begun to fall', () => {
  const seen = (hard: number) => ({ hard, of: 16, median: 30 });
  const at = (n: number) => ({ normal: seen(0), protanopia: seen(0), deuteranopia: seen(0), tritanopia: seen(n) });
  const isGood = (...moments: number[]) => judge({ wasps: moments.map(at) })[0].ok;
  expect(isGood(9, 0, 0, 0, 0, 0)).toBe(true);
  expect(isGood(0, 1, 0, 0, 0, 0)).toBe(false);
  expect(isGood(0, 0, 0, 0, 0, 1)).toBe(false);
});

it('at dawn there are not many more hard to see than later that day, however many those are', () => {
  const seen = (hard: number) => ({ hard, of: 37, median: 30 });
  const of = (n: number) => ({ normal: seen(0), protanopia: seen(0), deuteranopia: seen(0), tritanopia: seen(n) });
  const verdicts = [5, 12].map((day) =>
    [4, 5].map((more) => judge({ dawn: { rises: [0, day + more, day].map(of), day: [of(day)] } })[0].ok),
  );
  expect(verdicts).toEqual([
    [true, false],
    [true, false],
  ]);
});

it('the ring of a pumpkin with a wick does not look like the blow of an enemy, and the old colours did', () => {
  const failed = (wick: ReturnType<typeof ringApart>): boolean => judge({ wick }).some(({ ok }) => !ok);
  expect(failed(ringApart())).toBe(false);
  expect(failed(ringApart(['#ffcf6e', '#f9963a']))).toBe(true);
});

/** Changes the text of the game already built. */
const swap =
  (from: string, to: string) =>
  (dist: string): void => {
    const assets = join(dist, 'assets');
    const changed = readdirSync(assets).filter((file) => {
      const path = join(assets, file);
      const text = file.endsWith('.js') ? readFileSync(path, 'utf8') : '';
      if (!text.includes(from)) return false;
      writeFileSync(path, text.replace(from, to));
      return true;
    });
    if (changed.length !== 1) throw new Error(`the game no longer contains "${from}": update this test`);
  };

describe('the night of the game', { timeout: 90_000 }, () => {
  afterAll(() => rmSync(WORK, { recursive: true, force: true }));
  /** The same part of the world with a quarter of the pixels: CI draws them by software. */
  const lab: Lab = { work: WORK, size: { width: 640, height: 360 }, open: sharedBrowser };
  beforeAll(async () => {
    lab.dist = await sharedClient();
  });
  const failures = (results: Parameters<typeof judge>[0]): string[] =>
    judge(results).flatMap((v) => (v.ok === false ? [v.label.split(' ')[0]] : []));

  // Each one opens from two to five pages. Three of them in the same test once took 82% of its limit in CI.
  it.each<[string, Part]>([
    ['the warnings stand out for everyone', 'warning'],
    ['the warnings stand out while the light goes over them', 'turning'],
    ['a wasp stands out for everyone while the night falls, wherever it is', 'wasps'],
    ['the floor does not flicker', 'shimmer'],
    ['it stays dark with a whole team', 'lit'],
    ['the lava stands out for everyone, and so does where it will come up', 'lava'],
    ['the White Hunger stands out for everyone, and so does what is about to freeze', 'ice'],
    ['the way that the Queen will run stands out for everyone', 'lane'],
  ])('%s', async (_, part) => {
    expect(failures(await luz([part], lab))).toEqual([]);
  });

  it('whoever plays is seen on the snow by day', async () => {
    const { players } = await luz(['players'], { ...lab, biome: Biome.Ice });
    expect(judge({ players }, true).map(({ ok }) => ok)).toEqual([true]);
  });

  it('the measures notice a pattern fixed to the screen and lights that add up', async () => {
    const onScreen = '(int(gl_FragCoord.y) / 2 & 3) * 4 + (int(gl_FragCoord.x) / 2 & 3)';
    const fixed = await luz(['shimmer'], {
      ...lab,
      biome: null,
      spoil: swap('(unit.y & 3) * 4 + (unit.x & 3)', onScreen),
    });
    expect(fixed.shimmer.camera).toBeGreaterThan(1);
    const added = await luz(['lit'], { ...lab, biome: null, spoil: swap('blendMode = "max"', 'blendMode = "screen"') });
    expect(failures(added)).toEqual(['suelo', 'suelo']);
  });

  it('is seen, and nothing is said in the console, on a card that does not take the shader', async () => {
    const { warning, lit } = await luz(['warning', 'lit'], {
      ...lab,
      biome: null,
      spoil: swap('texelFetch(uLight', 'nothing(uLight'),
    });
    expect(failures({ warning })).toEqual([]);
    expect(lit.alone).toBeGreaterThan(2);
    expect(lit.together).toBeLessThan(80);
  });
});
