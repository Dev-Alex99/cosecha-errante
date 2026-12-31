import { Sprite, Texture, TextureSource } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILDINGS, Building, FOUNTAIN, HILL, RUINS, type Village as Rebuilt } from '@ce/shared';
import granary from '../src/art/drawings/granary.ts';
import type { Sketch } from '../src/art/sketch.ts';
import { BUILDING_CARDS, DETAILS } from '../src/entities/buildings.ts';
import { CHEERS, COMES_IN, NEIGHBOURS, type Place } from '../src/entities/neighbours.ts';
import { GRANARY_RAISED, PIECE } from '../src/entities/raised.ts';
import { FALLS, WORKS_FOR } from '../src/entities/raising.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { Village, partOf } from '../src/render/village.ts';
import { packedClips } from './packed.ts';

const heard: string[] = [];
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: string) => heard.push(cue) }));
beforeEach(() => void (heard.length = 0));

const { Granary } = Building;
const having = (level: number, given: number[] = [], relic = false): Rebuilt => ({
  ...RUINS,
  works: { [Granary]: { level, given, relic } },
});
const DT = 1 / 60;
const { at: DOOR } = BUILDING_CARDS[Granary];

function open() {
  const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const layers = new Layers();
  const lights: { x: number; y: number }[] = [];
  const scene = {
    assets: { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name)! },
    lights: { add: (x: number, y: number) => void lights.push({ x, y }), dark: 0 },
    fx: { puff() {}, jolt() {}, flash() {} },
    layers,
    time: 0,
  };
  const village = new Village(scene as unknown as Scene, layers.land);
  /** What is seen of that clip, whole. */
  const seen = (clip: string): Sprite[] => {
    const frames = new Set(clips.get(clip)!.layers.body!.map((frame) => frame?.texture));
    return [...layers.land.children, ...layers.bodies.children].filter(
      (s): s is Sprite => s instanceof Sprite && s.visible && frames.has(s.texture),
    );
  };
  return {
    scene,
    lights,
    seen,
    layers,
    /** For that long. The first frame of all is that of whoever has just come. */
    play(rebuilt: Rebuilt | null, seconds: number, ends = false): void {
      for (let left = Math.round(seconds / DT); left > 0; left--) {
        lights.length = 0;
        scene.time += DT;
        village.draw(DT, rebuilt, 0, ends, false);
      }
    },
    /** The pieces of the granary that are seen: each one is a bit of a drawing, held by its foot. */
    pieces: (): Sprite[] => {
      const whole = new Set(
        [...clips.values()].flatMap(({ layers: all }) =>
          Object.values(all).flatMap((f) => f.map((one) => one?.texture)),
        ),
      );
      return layers.bodies.children.filter(
        (s): s is Sprite => s instanceof Sprite && s.visible && s.x === DOOR.x && !whole.has(s.texture),
      );
    },
  };
}
const walks = (s: { seen: (clip: string) => Sprite[] }, who: string): Sprite | undefined =>
  ['Walk', 'Stand', 'Cheer', 'Work'].flatMap((does) => {
    try {
      return s.seen(`neighbour.${who}${does}`);
    } catch {
      return [];
    }
  })[0];

describe('una obra que se levanta', () => {
  it('cada pieza que cambia de un nivel al siguiente está en su mapa, y ninguna otra', () => {
    const { width, height, left, up } = PIECE,
      { size, feet, clips } = granary;
    const bodies = ['ruin', 'first', 'second', 'third'].map((stage) => clips[stage].body as Sketch);
    const between = bodies.slice(1).map((after, i) => {
      const map = GRANARY_RAISED[i].map((row) => row.replaceAll('#', '.').split(''));
      after.pixels.forEach((color, at) => {
        if (color === bodies[i].pixels[at]) return;
        const [x, y] = [(at % size.width) - feet.x, Math.floor(at / size.width) - feet.y];
        map[Math.floor((y + up) / height)][Math.floor((x + left) / width)] = '#';
      });
      return map.map((row) => row.join(''));
    });
    expect(between).toEqual(GRANARY_RAISED);
  });

  it('con lo que se entrega crece, y con la reliquia, más; hasta lo último no se da por hecha', () => {
    const parts = [RUINS, having(0, [1]), having(0, [1], true), having(0, [3, 2, 1])].map((v) => partOf(v, Granary));
    expect(parts).toEqual([0, 1 / 9, 4 / 9, 6 / 9]);
    expect(partOf(having(3), Granary)).toBe(0);
    expect(partOf(RUINS, Building.Inn)).toBe(0);
  });

  it('quien entrega ve caer unas cuantas piezas en su sitio, con su ruido, y luego nada se mueve', () => {
    const s = open();
    s.play(RUINS, 0.1);
    expect(s.pieces()).toEqual([]);
    let highest = DOOR.y;
    for (let i = 0; i < 30; i++) {
      s.play(having(0, [1]), DT);
      highest = Math.min(highest, ...s.pieces().map(({ y }) => y));
    }
    expect(highest).toBeLessThan(DOOR.y - FALLS.height / 2);
    s.play(having(0, [1]), 3);
    expect(s.pieces().every(({ y }) => y === DOOR.y)).toBe(true);
    const planks = heard.filter((cue) => cue === 'plank').length;
    expect(planks).toBeGreaterThan(2);
    s.play(having(0, [1]), 1);
    expect(heard.filter((cue) => cue === 'plank')).toHaveLength(planks);
    s.play(having(0, [3]), 3);
    expect(heard.filter((cue) => cue === 'plank').length).toBeGreaterThan(planks);
  });

  it('con lo último cae todo lo que faltaba, en lo que dura su sonido, y queda entera', () => {
    const s = open();
    s.play(having(2, [9, 5, 3]), 0.1);
    const before = s.pieces().length;
    expect(before).toBeGreaterThan(40);
    s.play(having(3), FALLS.finale * 0.8);
    expect(s.seen('granary.third')).toEqual([]);
    s.play(having(3), FALLS.finale * 0.3);
    expect(s.seen('granary.third')).toHaveLength(1);
    expect(s.pieces()).toEqual([]);
    // Its sound is that of the event, and not that of each piece.
    expect(heard).not.toContain('plank');
  });

  it('quien llega después la encuentra como está', () => {
    const s = open();
    s.play(having(1, [6]), DT);
    expect(s.pieces().every(({ y }) => y === DOOR.y)).toBe(true);
    expect(heard).toEqual([]);
    s.play(null, DT);
    expect(s.pieces()).toEqual([]);
    s.play(having(3), DT);
    expect(s.seen('granary.third')).toHaveLength(1);
  });
});

describe('quienes viven allí', () => {
  const walls = [FOUNTAIN, ...Object.values(BUILDINGS).flatMap(({ walls: w }) => w ?? [])];
  const isFree = ({ x, y }: Place): boolean =>
    Math.hypot((x - HILL.x) / HILL.rx, (y - HILL.y) / HILL.ry) < 1 &&
    walls.every((w) => x < w.left - 4 || x > w.right + 4 || y < w.top - 4 || y > w.bottom + 4);

  it.each(NEIGHBOURS.map((card) => [card.walk, card] as const))('%s no atraviesa ninguna pared', (_, { round }) => {
    const path = [...COMES_IN, ...round, round[0]];
    for (let i = 1; i < path.length; i++)
      for (let t = 0; t <= 1; t += 0.02) {
        const at = {
          x: path[i - 1].x + (path[i].x - path[i - 1].x) * t,
          y: path[i - 1].y + (path[i].y - path[i - 1].y) * t,
        };
        expect(isFree(at), `${i}: ${Math.round(at.x)}, ${Math.round(at.y)}`).toBe(true);
      }
  });

  it('el albañil está desde el principio, y los demás vuelven andando cuando se termina un nivel', () => {
    const s = open();
    s.play(RUINS, 1);
    expect(walks(s, 'mason')).toBeDefined();
    expect(walks(s, 'child')).toBeUndefined();
    s.play(having(1), FALLS.finale + 0.3);
    expect(walks(s, 'child')?.x).toBeGreaterThan(COMES_IN[0].x - 20);
    s.play(having(1), CHEERS + 8);
    expect(walks(s, 'child')?.x).toBeLessThan(COMES_IN[1].x);
    // Whoever comes later finds them there.
    const later = open();
    later.play(having(2), DT);
    for (const who of ['mason', 'child', 'baker', 'miller']) expect(walks(later, who)?.x).toBeLessThan(810);
    expect(later.seen('hen.peck').length + later.seen('hen.walk').length).toBe(3);
  });

  it('cuando alguien entrega, el albañil va a la obra y da martillazos hasta que se acaba el trabajo', () => {
    const s = open();
    s.play(RUINS, 0.1);
    s.play(having(0, [1]), WORKS_FOR - 0.5);
    expect(s.seen('neighbour.masonWork')).toHaveLength(1);
    expect(heard).toContain('hammer');
    s.play(having(0, [1]), 1);
    expect(s.seen('neighbour.masonWork')).toEqual([]);
  });

  it('celebran cada nivel, y se despiden de la bestia', () => {
    const s = open();
    s.play(having(0, [3, 2, 1]), 0.1);
    s.play(having(1), FALLS.finale + 0.2);
    expect(s.seen('neighbour.masonCheer')).toHaveLength(1);
    s.play(having(1), CHEERS);
    expect(s.seen('neighbour.masonCheer')).toEqual([]);
    s.play(having(1), DT, true);
    expect(s.seen('neighbour.masonCheer')).toHaveLength(1);
  });
});

describe('lo que vuelve al pueblo', () => {
  it('la fuente vuelve a correr y la tierra reverdece', () => {
    const s = open();
    s.play(RUINS, DT);
    expect([s.seen('fountain.dry').length, s.seen('fountain.runs').length]).toEqual([1, 0]);
    expect(s.seen('village.green')).toEqual([]);
    s.play(having(1), FALLS.finale + 0.3);
    expect([s.seen('fountain.dry').length, s.seen('fountain.runs').length]).toEqual([0, 1]);
    const [{ alpha }] = s.seen('village.green');
    expect(alpha).toBeGreaterThan(0);
    s.play(having(1), 3);
    expect(s.seen('village.green')[0].alpha).toBeGreaterThan(alpha);
  });

  it('al caer la tarde se encienden los faroles y las ventanas de lo que ya está en pie', () => {
    const s = open();
    s.play(having(1), DT);
    expect(s.lights).toEqual([]);
    s.scene.lights.dark = 0.5;
    s.play(having(1), DT);
    const lamps = DETAILS.filter(({ from, light }) => light && from <= 1);
    expect(s.lights).toHaveLength(lamps.length + 1);
    expect(s.lights).toContainEqual({ x: DOOR.x, y: DOOR.y });
    s.play(RUINS, DT);
    expect(s.lights).toEqual([]);
  });
});
