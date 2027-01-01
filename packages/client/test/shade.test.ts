import { Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import type { ClipArt } from '../src/art/atlas.ts';
import { timelineOf } from '../src/art/timeline.ts';
import type { Sky } from '../src/entities/sky.ts';
import { Figure } from '../src/render/figure.ts';
import { createStance } from '../src/render/clips.ts';
import { Layers } from '../src/render/layers.ts';
import { shadeBodies } from '../src/render/lights.ts';
import { SQUASH, Shade, blend } from '../src/render/shade.ts';

const SKY: Sky = { dusk: 0x806040, night: 0x201040, body: 0x8080c0, seconds: 3 };
const WHITE = 0xffffff;
const channels = (color: number): number[] => [color >> 16, (color >> 8) & 255, color & 255];

/** Something that stands there, with its own colour. */
const body = (x: number, depth: number, tint: number) => ({ sprite: { x, tint }, depth });

/** The sky after that many seconds of night, at 60 frames per second. */
function after(seconds: number, shade = new Shade(SKY)): Shade {
  for (let i = 0; i < Math.round(seconds * 60); i++) shade.begin(1 / 60, 1);
  return shade;
}

describe('la caída de la noche', () => {
  it('de día no cambia ningún color, haya las luces que haya', () => {
    const shade = new Shade(SKY);
    shade.begin(1 / 60, 0);
    shade.add(0, 0, 50, 0xff0000, 1);
    expect([shade.dark, shade.count, shade.floor]).toEqual([0, 0, WHITE]);
    expect(shade.tint(body(0, 0, 0x123456))).toBe(0x123456);
  });

  it('dura lo que dice el cielo, pasa por el atardecer y vuelve igual', () => {
    expect(after(1.35).floor).toBe(SKY.dusk);
    const shade = after(3);
    expect(shade.dark).toBeCloseTo(1, 6);
    expect(shade.floor).toBe(SKY.night);
    for (let i = 0; i < 200; i++) shade.begin(1 / 60, 0);
    expect([shade.dark, shade.floor]).toEqual([0, WHITE]);
  });

  it('puede quedarse a medias, como la tarde del pueblo, y volver de una noche hasta ahí', () => {
    const shade = new Shade(SKY);
    for (let i = 0; i < 300; i++) shade.begin(1 / 60, 0.4);
    expect(shade.dark).toBe(0.4);
    after(3, shade);
    for (let i = 0; i < 300; i++) shade.begin(1 / 60, 0.4);
    expect(shade.dark).toBe(0.4);
  });

  it('el suelo solo se oscurece, sin saltos de un cuadro a otro', () => {
    const shade = new Shade(SKY);
    let before = channels(shade.floor);
    for (let i = 0; i < 180; i++) {
      shade.begin(1 / 60, 1);
      const now = channels(shade.floor);
      const sum = (c: number[]): number => c[0] + c[1] + c[2];
      expect(sum(now)).toBeLessThanOrEqual(sum(before));
      for (let c = 0; c < 3; c++) expect(Math.abs(now[c] - before[c])).toBeLessThan(6);
      before = now;
    }
  });
});

describe('otro cielo', () => {
  const OTHER: Sky = { dusk: 0x905050, night: 0x401030, body: 0xa080c0, seconds: 3 };
  const fall = (shade: Shade, frames: number, night: boolean, sky?: Sky): Shade => {
    for (let i = 0; i < frames; i++) shade.begin(1 / 60, night ? 1 : 0, sky);
    return shade;
  };

  it('entra de día, y no en mitad de una noche', () => {
    expect(fall(new Shade(SKY), 200, true, OTHER).floor).toBe(OTHER.night);
    // The colour of a night that has already fallen does not jump.
    const shade = fall(after(3), 60, true, OTHER);
    expect(shade.floor).toBe(SKY.night);
    // Once it is over, the next one is the other.
    fall(fall(shade, 200, false, OTHER), 200, true, OTHER);
    expect(shade.floor).toBe(OTHER.night);
  });

  it('con la misma noche puede cambiar cómo amanece', () => {
    const dawn: Sky = { ...SKY, dusk: 0xffb070 };
    // Half way, which is where its dusk is.
    const floor = (sky: Sky): number => fall(after(3), 99, false, sky).floor;
    expect(floor(dawn)).not.toBe(floor(SKY));
    expect(fall(after(3), 1, true, dawn).floor).toBe(SKY.night);
  });
});

describe('las luces', () => {
  it('se encienden poco a poco cuando ya oscurece', () => {
    const strength = (seconds: number): number => {
      const shade = after(seconds);
      shade.add(0, 0, 50, WHITE, 1);
      return shade.count === 0 ? 0 : shade.lights[0].strength;
    };
    expect(strength(0.4)).toBe(0);
    expect(strength(1.5)).toBeGreaterThan(0.2);
    expect(strength(1.5)).toBeLessThan(0.6);
    expect(strength(3)).toBeCloseTo(1, 6);
  });

  it('caen en un píxel entero, para que el borde de sus bandas no hierva', () => {
    const shade = after(3);
    shade.add(10.4, -3.6, 50, WHITE, 1);
    expect(shade.lights[0]).toMatchObject({ x: 10, y: -4 });
  });

  it('en cada cuadro se vuelven a usar los mismos objetos', () => {
    const shade = after(3);
    for (let i = 0; i < 3; i++) shade.add(i, 0, 50, WHITE, 1);
    const kept = [...shade.lights];
    shade.begin(1 / 60, 1);
    expect(shade.count).toBe(0);
    for (let i = 0; i < 2; i++) shade.add(-i, 0, 20, 0xff0000, 1);
    expect(shade.count).toBe(2);
    expect(shade.lights).toHaveLength(3);
    shade.lights.forEach((light, i) => expect(light).toBe(kept[i]));
  });
});

describe('el color de un cuerpo de noche', () => {
  it('lejos de toda luz no baja del mínimo, y conserva el suyo', () => {
    const shade = after(3);
    shade.add(0, 0, 50, WHITE, 1);
    expect(shade.tint(body(200, 0, WHITE))).toBe(SKY.body);
    expect(shade.tint(body(200, 0, 0xff8000))).toBe(0x804000);
  });

  it('bajo una luz recupera los canales de esa luz, y menos cuanto más lejos', () => {
    const shade = after(3);
    shade.add(0, 0, 50, 0xff0000, 1);
    expect(channels(shade.tint(body(0, 0, WHITE)))).toEqual([255, 0x80, 0xc0]);
    shade.add(200, 0, 50, 0x00ffff, 1);
    expect(channels(shade.tint(body(200, 0, WHITE)))).toEqual([0x80, 255, 255]);
    const [near] = channels(shade.tint(body(10, 0, WHITE))),
      [far] = channels(shade.tint(body(40, 0, WHITE)));
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0x80);
    // On the floor the light is wider than tall.
    expect(shade.tint(body(0, 40 / SQUASH, WHITE))).toBe(shade.tint(body(40, 0, WHITE)));
  });

  it('cuatro luces en el mismo sitio dan lo mismo que una', () => {
    const [one, four] = [after(3), after(3)];
    one.add(0, 0, 50, 0xffe2aa, 0.9);
    for (let i = 0; i < 4; i++) four.add(0, 0, 50, 0xffe2aa, 0.9);
    expect(four.tint(body(20, 0, WHITE))).toBe(one.tint(body(20, 0, WHITE)));
  });
});

it('mezcla dos colores canal a canal', () => {
  expect(blend(0x000000, 0xff8040, 0)).toBe(0);
  expect(blend(0x000000, 0xff8040, 1)).toBe(0xff8040);
  expect(blend(0x000000, 0xff8040, 0.5)).toBe(0x804020);
});

it('la noche oscurece el cuerpo y el color del jugador, no lo que brilla solo', () => {
  const layers = new Layers();
  const frame = [{ texture: Texture.EMPTY, ax: 0.5, ay: 1 }];
  const art: ClipArt = {
    timeline: timelineOf({ ticks: [1], loop: false, impact: null }),
    layers: { body: frame, team: frame, glow: frame },
    height: 9,
  };
  new Figure(layers, Texture.EMPTY).draw(art, 0, 3, 4, { ...createStance(), color: 0xff8040 });
  const shade = after(3);
  shadeBodies(shade, layers);
  const tints = layers.bodies.children.map((s) => s.tint);
  expect(tints).toEqual([shade.tint(body(3, 4, WHITE)), shade.tint(body(3, 4, 0xff8040)), WHITE]);
  expect(tints[0]).not.toBe(WHITE);
});
