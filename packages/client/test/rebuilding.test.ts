import { Sprite, Texture, TextureSource } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILDINGS, Building, FOUNTAIN, HILL, RUINS, type Village as Rebuilt } from '@ce/shared';
import granary from '../src/art/drawings/granary.ts';
import inn from '../src/art/drawings/inn.ts';
import lookout from '../src/art/drawings/lookout.ts';
import seedhouse from '../src/art/drawings/seedhouse.ts';
import workshop from '../src/art/drawings/workshop.ts';
import type { Sketch } from '../src/art/sketch.ts';
import { BUILDING_CARDS, DETAILS, LAND, WALKWAY } from '../src/entities/buildings.ts';
import { INN } from '../src/entities/inn.ts';
import { CHEERS, COMES_IN, NEIGHBOURS, STAYS, type Place } from '../src/entities/neighbours.ts';
import { GRANARY_RAISED, LOOKOUT_RAISED, PIECE, SEEDHOUSE_RAISED, WORKSHOP_RAISED } from '../src/entities/raised.ts';
import { FALLS, WORKS_FOR } from '../src/entities/raising.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { Village, partOf } from '../src/render/village.ts';
import { packedClips } from './packed.ts';

const heard: string[] = [],
  places: (Place | undefined)[] = [];
vi.mock('../src/sound/audio.ts', () => ({
  play(cue: string, at?: Place) {
    heard.push(cue);
    places.push(at);
  },
}));
beforeEach(() => void (heard.length = places.length = 0));

const { Granary } = Building;
const having = (level: number, given: number[] = [], relic = false): Rebuilt => ({
  ...RUINS,
  works: { [Granary]: { level, given, relic } },
});
const DT = 1 / 60;
/** How much the screen shakes when a building is finished: more than with any of its pieces. */
const DONE = 2.5;
const { at: DOOR } = BUILDING_CARDS[Granary];

function open() {
  const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
  const layers = new Layers();
  const lights: Place[] = [],
    puffs: Place[] = [],
    jolts: number[] = [];
  const scene = {
    assets: { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name)! },
    lights: { add: (x: number, y: number) => void lights.push({ x, y }), dark: 0 },
    fx: {
      puff: (x: number, y: number) => void puffs.push({ x, y }),
      jolt: (by: number) => void jolts.push(by),
      flash() {},
    },
    layers,
    time: 0,
  };
  const village = new Village(scene as unknown as Scene, layers.land, INN);
  let isHere = false;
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
    /** Where some dust has been raised. */
    puffs,
    jolts,
    seen,
    layers,
    /** For that long. The first frame of all is that of whoever has just come. */
    play(rebuilt: Rebuilt | null, seconds: number, ends = false, lies = 1): void {
      for (let left = Math.round(seconds / DT); left > 0; left--) {
        lights.length = 0;
        scene.time += DT;
        Object.assign(village.rest, { lies, leaves: ends });
        village.draw(DT, rebuilt, 0, !isHere);
        isHere = rebuilt !== null;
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
  it.each([
    ['granero', granary, ['ruin', 'first', 'second', 'third'], GRANARY_RAISED],
    ['mirador', lookout, ['ruin', 'first'], LOOKOUT_RAISED],
    ['semillero', seedhouse, ['ruin', 'first'], SEEDHOUSE_RAISED],
    ['taller', workshop, ['ruin', 'first', 'second'], WORKSHOP_RAISED],
    ['posada', inn, ['ruin', 'first', 'second'], INN.raised.raised],
  ] as const)('cada pieza que cambia de un nivel al siguiente del %s está en su mapa, y ninguna otra', (...of) => {
    const [, { size, feet, clips }, stages, raised] = of,
      { width, height, left, up, across } = PIECE;
    const bodies = stages.map((stage) => clips[stage].body as Sketch);
    const between = bodies.slice(1).map((after, i) => {
      const map = raised[i].map(() => Array.from({ length: across }, () => '.'));
      after.pixels.forEach((color, at) => {
        if (color === bodies[i].pixels[at]) return;
        const [x, y] = [(at % size.width) - feet.x, Math.floor(at / size.width) - feet.y];
        map[Math.floor((y + up) / height)][Math.floor((x + left) / width)] = '#';
      });
      return map.map((row) => row.join('').replace(/\.+$/, ''));
    });
    expect(between).toEqual(raised);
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

  it('las piezas son el dibujo entero, cada una donde le toca', () => {
    const s = open();
    // So little that nothing has changed yet.
    s.play(RUINS, DT);
    const [ruin] = s.seen('granary.ruin'),
      { frame } = ruin.texture,
      foot = { x: frame.x + ruin.anchor.x * frame.width, y: frame.y + ruin.anchor.y * frame.height };
    s.play(having(0, [1]), DT);
    const pieces = s.pieces().filter(({ y }) => y === DOOR.y);
    // Where the foot of the building is, as each of them has it.
    for (const { texture, anchor } of pieces) {
      expect(texture.frame.x + anchor.x * texture.frame.width).toBeCloseTo(foot.x, 3);
      expect(texture.frame.y + anchor.y * texture.frame.height).toBeCloseTo(foot.y, 3);
    }
    const area = pieces.reduce((sum, { texture }) => sum + texture.frame.width * texture.frame.height, 0);
    expect(area).toBeCloseTo(frame.width * frame.height, 3);
    expect(new Set(pieces.map(({ texture: { frame: at } }) => `${at.x},${at.y}`)).size).toBe(pieces.length);
  });

  it('se levanta del suelo hacia arriba, una pieza tras otra, y cada una levanta su polvo', () => {
    const s = open();
    s.play(RUINS, DT);
    const times: number[] = [];
    for (let i = 0; i < 4 / DT; i++) {
      const before = heard.length;
      s.play(having(0, [3, 2]), DT);
      for (let n = before; n < heard.length; n++) if (heard[n] === 'plank') times.push(s.scene.time);
    }
    const dust = s.puffs.filter(({ y }) => y < DOOR.y + 12).map(({ y }) => y);
    expect(dust.length).toBeGreaterThanOrEqual(times.length);
    expect(times.length).toBeGreaterThan(8);
    for (let i = 1; i < times.length; i++) {
      expect(times[i] - times[i - 1]).toBeGreaterThan(FALLS.every - 1.5 * DT);
      expect(times[i] - times[i - 1]).toBeLessThan(FALLS.every + 1.5 * DT);
    }
    const heights = s.puffs.slice(0, times.length).map(({ y }) => y);
    expect(heights).toEqual(heights.toSorted((a, b) => b - a));
  });

  it('cada pieza suena donde cae, que es de donde sale su polvo', () => {
    const s = open();
    s.play(RUINS, DT);
    s.play(having(0, [3]), 3);
    const planks = places.filter((_, i) => heard[i] === 'plank'),
      dust = s.puffs.filter((at) => planks.some((one) => one!.x === at.x && Math.abs(one!.y - at.y) < 6));
    expect(planks.length).toBeGreaterThan(2);
    expect(dust).toHaveLength(planks.length);
    expect(new Set(planks.map((at) => `${at!.x},${at!.y}`)).size).toBe(planks.length);
  });

  it('mientras se levanta tiene su sombra, y lo que falta está por encima de lo más alto', () => {
    const s = open();
    const boards = (): number[] => s.layers.signs.children.filter((one) => one.visible).map(({ y }) => y);
    s.play(RUINS, DT);
    const shadows = s.layers.shadows.children.filter((one) => one.visible).length,
      low = boards()[0];
    s.play(having(0, [1]), DT);
    expect(s.layers.shadows.children.filter((one) => one.visible)).toHaveLength(shadows);
    const roof = Math.min(...s.pieces().map((one) => DOOR.y - one.anchor.y * one.height));
    expect(boards()[0]).toBeLessThan(roof);
    expect(boards()[0]).toBeLessThanOrEqual(low);
  });

  it('sus dibujos se cortan una vez, la luz de un cuadro no se queda en el siguiente y al irse no dejan nada', () => {
    const s = open();
    s.play(having(1, [6]), DT);
    const cuts = s.pieces().map(({ texture }) => texture);
    for (const one of s.pieces()) one.tint = 0x123456;
    s.play(having(1, [6]), DT);
    expect(s.pieces().map(({ texture }) => texture)).toEqual(cuts);
    expect(s.pieces().every((one, i) => one.texture === cuts[i] && one.tint === 0xffffff)).toBe(true);
    s.play(null, DT);
    expect(cuts.every(({ destroyed }) => destroyed)).toBe(true);
  });

  it('dos niveles de una vez no se levantan: nadie ha visto lo que hubo en medio', () => {
    const s = open();
    s.play(RUINS, DT);
    s.play(having(2), DT);
    expect(s.seen('granary.second')).toHaveLength(1);
    expect(s.pieces()).toEqual([]);
  });

  it('mientras cae lo último ya no pide nada, y al quedar entera lo celebra una vez', () => {
    const s = open();
    // Those of the granary: the seedhouse is well below it, and the others, to its right.
    const asks = (): number =>
      s.layers.signs.children.filter(({ visible, x, y }) => visible && x < DOOR.x + 60 && y < DOOR.y).length;
    s.play(having(0, [3, 2, 1]), DT);
    expect(asks()).toBeGreaterThan(0);
    s.play(having(1), DT);
    expect(asks()).toBe(0);
    s.play(having(1), FALLS.finale * 0.8);
    expect(s.jolts).not.toContain(DONE);
    s.play(having(1), FALLS.finale);
    expect(s.jolts.filter((one) => one === DONE)).toHaveLength(1);
    // What the next level needs.
    expect(asks()).toBeGreaterThan(0);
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
    // All green, and nobody has just given anything.
    const later = open();
    later.play(having(1, [6]), DT);
    const [{ alpha }] = later.seen('village.green');
    later.play(having(1, [6]), 5);
    expect(later.seen('village.green')[0].alpha).toBe(alpha);
    expect(later.seen('neighbour.masonWork')).toEqual([]);
  });
});

describe('quienes viven allí', () => {
  const walls = [FOUNTAIN, ...Object.values(BUILDINGS).flatMap(({ walls: w }) => w ?? [])];
  const isFree = ({ x, y }: Place): boolean =>
    Math.hypot((x - HILL.x) / HILL.rx, (y - HILL.y) / HILL.ry) < 1 &&
    walls.every((w) => x < w.left - 4 || x > w.right + 4 || y < w.top - 4 || y > w.bottom + 4);

  it.each([...NEIGHBOURS, INN.lives].map((card) => [card.walk, card] as const))(
    '%s no atraviesa ninguna pared',
    (_, { round }) => {
      const path = [...COMES_IN, ...round, round[0]];
      for (let i = 1; i < path.length; i++)
        for (let t = 0; t <= 1; t += 0.02) {
          const at = {
            x: path[i - 1].x + (path[i].x - path[i - 1].x) * t,
            y: path[i - 1].y + (path[i].y - path[i - 1].y) * t,
          };
          expect(isFree(at), `${i}: ${Math.round(at.x)}, ${Math.round(at.y)}`).toBe(true);
        }
    },
  );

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

  it('cada uno va de un sitio a otro sin saltos, mira hacia donde anda y se queda un rato', () => {
    const s = open(),
      { round, pace } = NEIGHBOURS[0];
    const look = () => {
      s.play(RUINS, DT);
      const { x, y, scale } = walks(s, 'mason')!;
      return { x, y, side: Math.sign(scale.x), walks: s.seen('neighbour.masonWalk').length > 0 };
    };
    const all = Array.from({ length: 60 / DT }, look);
    const steps = all.slice(1).map((now, i) => ({ ...now, dx: now.x - all[i].x, dy: now.y - all[i].y }));
    // What it walks in a frame, and what it is rounded to.
    expect(Math.max(...steps.map(({ dx, dy }) => Math.hypot(dx, dy)))).toBeLessThan(pace * DT + 1.5);
    expect(steps.filter((one) => one.walks && one.dx !== 0 && Math.sign(one.dx) !== one.side)).toEqual([]);
    const placeOf = (at: Place): number => round.findIndex(({ x, y }) => Math.hypot(at.x - x, at.y - y) < 1);
    const visited = new Set(steps.filter((one) => !one.walks).map(placeOf));
    expect([...visited].toSorted((a, b) => a - b)).toEqual(round.map((_, i) => i));
    // Each time that it stands still, in frames. The first and the last one are not whole.
    const stays = steps
      .map(({ walks: goes }) => (goes ? 'w' : '-'))
      .join('')
      .split(/w+/)
      .slice(1, -1)
      .map(({ length }) => length * DT);
    expect(Math.min(...stays)).toBeGreaterThan(STAYS.least - 3 * DT);
    expect(Math.max(...stays)).toBeLessThan(STAYS.most + 3 * DT);
  });

  it('quien vuelve entra andando por el camino, sin pararse hasta su sitio', () => {
    const s = open();
    s.play(having(0, [3, 2, 1]), 0.1);
    s.play(having(1), FALLS.finale + CHEERS + 0.5);
    const start = walks(s, 'child')!.x;
    for (let i = 0; i < 2 / DT; i++) {
      s.play(having(1), DT);
      expect(s.seen('neighbour.childWalk')).toHaveLength(1);
    }
    expect(walks(s, 'child')!.x).toBeLessThan(start - 20);
    // Another village, without anybody, and the same one again: now she lives there.
    s.play(null, DT);
    s.play(having(1), DT);
    const { x, y } = walks(s, 'child')!;
    const { round } = NEIGHBOURS.find(({ walk }) => walk === 'neighbour.childWalk')!;
    expect(Math.min(...round.map((at) => Math.hypot(at.x - x, at.y - y)))).toBeLessThan(2);
  });

  it('cuando alguien entrega, el albañil va a la obra y da martillazos hasta que se acaba el trabajo', () => {
    const s = open();
    s.play(RUINS, 0.1);
    s.play(having(0, [1]), WORKS_FOR - 1);
    expect(s.seen('neighbour.masonWork')).toHaveLength(1);
    const blows = heard.filter((cue) => cue === 'hammer').length;
    expect(blows).toBeGreaterThan(2);
    // The hammer goes up and down, and each blow throws sparks.
    const poses = new Set<Texture>(),
      sparks = s.puffs.length;
    for (let i = 0; i < 0.4 / DT; i++) {
      s.play(having(0, [1]), DT);
      poses.add(s.seen('neighbour.masonWork')[0].texture);
    }
    expect(poses.size).toBeGreaterThan(1);
    expect(s.puffs.length - sparks).toBe(heard.filter((cue) => cue === 'hammer').length - blows);
    s.play(having(0, [1]), 1);
    expect(s.seen('neighbour.masonWork')).toEqual([]);
  });

  it('quien no trabaja en la obra sigue a su paso y a lo suyo', () => {
    const busy = open(),
      idle = open();
    for (const s of [busy, idle]) s.play(having(1), DT);
    for (let i = 0; i < 12; i++) {
      busy.play(having(1, [1 + (i % 2)]), 0.5);
      idle.play(having(1), 0.5);
      for (const who of ['child', 'baker']) {
        const [{ x, y }, other] = [busy, idle].map((s) => walks(s, who)!);
        expect({ x, y }).toEqual({ x: other.x, y: other.y });
      }
    }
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
    // And it is all gone with the place: nothing is left over the land.
    s.play(null, DT);
    const left = [LAND.clip.clip, LAND.green.clip, 'fountain.runs', 'fountain.dry', 'granary.first'];
    expect(left.flatMap(s.seen)).toEqual([]);
    // Another group that has nothing does not find it green.
    s.play(RUINS, DT);
    expect(s.seen('village.green')).toEqual([]);
  });

  it('lo que vuelve levanta polvo una vez, y quien llega después lo encuentra sin él', () => {
    const s = open();
    s.play(having(1), 1);
    expect(s.puffs).toEqual([]);
    s.play(having(1, [9, 5, 3], true), DT);
    s.play(having(2), FALLS.finale + 0.3);
    const cart = DETAILS.find(({ from }) => from === 2)!;
    const there = (): number => s.puffs.filter(({ x, y }) => x === cart.at.x && y === cart.at.y - 6).length;
    expect(there()).toBe(1);
    s.play(having(2), 1);
    expect(there()).toBe(1);
  });

  it('de día los faroles están apagados, y al irse no queda nada de todo el pueblo', () => {
    const s = open();
    const lit = (): number => s.seen('gate.lit').length;
    s.play(having(1), DT);
    expect([lit(), s.seen('gate.out').length]).toEqual([0, 2]);
    s.scene.lights.dark = 0.5;
    s.play(having(1), DT);
    expect([lit(), s.seen('gate.out').length]).toEqual([2, 0]);
    s.play(RUINS, DT);
    s.play(having(1), DT);
    s.play(null, DT);
    const { land, bodies, shadows, signs } = s.layers;
    for (const { children } of [land, bodies, shadows, signs])
      expect(children.filter((one) => one instanceof Sprite && one.visible)).toEqual([]);
  });

  it('la pasarela solo está mientras la bestia se tumba allí', () => {
    const s = open();
    s.play(RUINS, WALKWAY.seconds + 1);
    const laid = s.layers.land.children.filter((one) => one.visible).length;
    s.play(RUINS, WALKWAY.seconds + 1, true, 0);
    expect(s.layers.land.children.filter((one) => one.visible).length).toBeLessThan(laid);
  });

  it('al caer la tarde se encienden los faroles y las ventanas de lo que ya está en pie', () => {
    const s = open();
    s.play(having(1), DT);
    expect(s.lights).toEqual([]);
    s.scene.lights.dark = 0.5;
    s.play(having(1), DT);
    const lamps = DETAILS.filter(({ from, light }) => light && from <= 1);
    expect(s.lights).toEqual(expect.arrayContaining(lamps.map(({ at }) => at)));
    expect(s.lights).toContainEqual({ x: DOOR.x, y: DOOR.y });
    s.play(RUINS, DT);
    // Those of the way and of its gate are always there.
    const ruined = DETAILS.filter(({ from, light }) => light && from === 0).map(({ at }) => at);
    expect(s.lights).toHaveLength(ruined.length + WALKWAY.lamps.length);
    expect(s.lights).toEqual(expect.arrayContaining(ruined));
  });
});
