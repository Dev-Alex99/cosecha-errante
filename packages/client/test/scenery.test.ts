import type { Container, Sprite } from 'pixi.js';
import { expect, it } from 'vitest';
import { Biome, World, decodeSnapshot, encodeSnapshot, type BiomeId } from '@ce/shared';
import { BIOME_CARDS } from '../src/entities/biomes/index.ts';
import { MEADOW } from '../src/entities/sky.ts';
import { Beast } from '../src/render/beast.ts';
import type { FrameData } from '../src/render/moment.ts';
import { FRAME, walking } from './walk.ts';

it('el cielo, también el de la última noche, pasa de un bioma a otro con la frontera', () => {
  const { scenery, go } = walking();
  const { sky: forest, last: red } = BIOME_CARDS[Biome.Forest],
    { sky: ice, last: cold } = BIOME_CARDS[Biome.Ice];
  go(Biome.Forest, 1, true);
  expect(scenery.sky).toEqual(forest);
  expect(scenery.last).toEqual(red);
  const between: number[] = [];
  for (let i = 0; i < 3000; i++) {
    go(Biome.Ice, 1);
    const { seconds } = scenery.sky;
    if (seconds < forest.seconds && seconds > ice.seconds) between.push(scenery.last.falls.night);
  }
  // Little by little, and both at once.
  expect(new Set(between).size).toBeGreaterThan(10);
  expect(between[0]).not.toBe(cold.falls.night);
  expect(scenery.sky).toEqual(ice);
  expect(scenery.last).toEqual(cold);
});

it('dice una sola vez que la bestia entra en otro bioma, y no al llegar a la partida', () => {
  const { go } = walking();
  expect(go(Biome.Forest, 60, true)).not.toContain(true);
  const said = go(Biome.Volcano, 2000);
  expect(said[0]).toBe(true);
  expect(said.filter(Boolean)).toHaveLength(1);
});

it('sin los biomas, que llegan después, la bestia anda por la pradera, y entra en el suyo cuando llegan', () => {
  const { scene, scenery, go } = walking();
  const { lands } = scenery;
  scenery.lands = null;
  expect(go(Biome.Volcano, 30)).not.toContain(true);
  expect(scenery.sky).toEqual(MEADOW);
  expect([scenery.crosses, scenery.cardAt(0), scenery.skinAt(0, 'leg')]).toEqual([false, undefined, scene.assets.leg]);
  scenery.step(0, 0);
  scenery.tread(0, 1);
  scenery.lands = lands;
  go(Biome.Volcano, 1);
  expect(scenery.crosses).toBe(true);
  go(Biome.Volcano, 900);
  expect(scenery.cardAt(0)).toBe(BIOME_CARDS[Biome.Volcano]);
});

it('cada parte del bioma va en su sitio, y no se ve ni cuesta nada hasta que hay uno', () => {
  let ready = false;
  const { scene, scenery, planes, go } = walking(() => ready);
  const { land, veil } = scene.layers;
  scenery.cover();
  const { grounds } = scenery;
  // From the bottom up, with the shell of the biome over the bare one.
  expect(land.children.filter((one) => Object.values(grounds).includes(one as Container))).toEqual([
    grounds.land,
    grounds.floor,
    grounds.stand,
    grounds.shell,
  ]);
  expect([planes.land.parent, planes.shell.parent, planes.veil.parent]).toEqual([grounds.land, grounds.shell, veil]);
  expect(grounds.tracks.parent).toBe(scene.layers.soil);
  const bare = land.children[land.children.indexOf(grounds.shell) - 1];
  const seen = (): boolean[] => [planes.land, planes.shell, veil, scene.layers.air, bare].map(({ visible }) => visible);
  scenery.draw(1 / 30, null, 1, false, FRAME, Infinity);
  expect(seen()).toEqual([false, false, false, false, true]);
  ready = true;
  go(Biome.Forest, 1, true);
  expect(seen()).toEqual([true, true, true, true, false]);
});

it('tras el menú se entra en el bosque, andando o de pie, y no se anuncia', () => {
  for (const stands of [false, true]) {
    const { scenery } = walking();
    const said = Array.from({ length: stands ? 1 : 300 }, () => {
      scenery.draw(1 / 30, null, stands ? 0 : 1, stands, FRAME, Infinity);
      return [scenery.begins, scenery.crosses];
    });
    expect(said.some(([begins]) => begins)).toBe(false);
    // It is dark until it is there.
    expect(said.some(([, crosses]) => crosses)).toBe(false);
    expect([scenery.cardAt(0), scenery.crosses]).toEqual([BIOME_CARDS[Biome.Forest], false]);
  }
});

it('hasta que el siguiente no está listo se sigue viendo el de antes', () => {
  // How it comes in then is in arrival.test.ts.
  const { scenery, go } = walking((biome) => biome === Biome.Forest);
  go(Biome.Forest, 1, true);
  expect(go(Biome.Ice, 90)).not.toContain(true);
  expect(scenery.cardAt(0)).toBe(BIOME_CARDS[Biome.Forest]);
});

it('los árboles y las rocas del bioma se ven, y se van con el terreno', () => {
  const { scene, go } = walking();
  // Those that have a picture, and where they are.
  const there = (layer: Container): number[] =>
    (layer.children as Container[]).flatMap((s) =>
      s.children.length > 0 ? there(s) : s.visible && s.getSize().width > 1 ? [s.getGlobalPosition().x] : [],
    );
  go(Biome.Forest, 1, true);
  const before = there(scene.layers.land);
  expect(before.length).toBeGreaterThan(10);
  go(Biome.Forest, 5);
  const after = there(scene.layers.land);
  expect(after.filter((x) => before.includes(x + 5)).length).toBeGreaterThan(8);
});

it('con menos movimiento, la nieve no brilla ni la lava corre: solo pasa el terreno', () => {
  for (const calm of [false, true]) {
    const { scene, surfaces, go } = walking();
    scene.calm = calm;
    const seen = [1, 2.5].map((time) => {
      scene.time = time;
      go(Biome.Ice, 1);
      return surfaces.time;
    });
    expect(new Set(seen).size).toBe(calm ? 1 : 2);
  }
});

it('con menos movimiento, lo que vuela casi no se mueve, y lo que brilla no parpadea', () => {
  for (const biome of Object.values(Biome)) {
    const [windy, calm] = [false, true].map((calm) => {
      const { scene, scenery, go } = walking();
      scene.calm = calm;
      // At night, which is when most of them shine.
      Object.assign(scene.lights, { dark: 1 });
      scene.time = 5;
      go(biome, 1, true);
      expect(scenery.cardAt(0)).toBe(BIOME_CARDS[biome]);
      // What the light takes its colour from, and what shines by itself.
      const layers = scene.layers.air.children as Container[];
      const now = () =>
        layers.map(({ children }) =>
          children.filter(({ visible }) => visible).map(({ x, y, alpha }) => ({ x, y, alpha })),
        );
      const before = now();
      scene.time += 0.5;
      go(biome, 1);
      // Some come in at an edge as others go out, so each one is compared with the nearest that there was.
      const pairs = now().map((all, layer) =>
        all.map((one) => {
          const far = (other: typeof one): number => Math.hypot(other.x - one.x, other.y - one.y);
          const nearest = before[layer].reduce((best, other) => (far(other) < far(best) ? other : best));
          return { far: far(nearest), blinks: Math.abs(nearest.alpha - one.alpha) };
        }),
      );
      const fars = pairs
        .flat()
        .map(({ far }) => far)
        .toSorted((a, b) => a - b);
      return {
        far: fars[Math.floor(fars.length * 0.9)],
        blinks: pairs[1].reduce((sum, { blinks }) => sum + blinks, 0) / Math.max(1, pairs[1].length),
        shine: pairs[1].length,
      };
    });
    expect(windy.far).toBeGreaterThan(5);
    // Less than 12 units per second, even the nearest ones.
    expect(calm.far).toBeLessThan(6);
    if (windy.shine === 0) continue;
    expect(windy.blinks).toBeGreaterThan(calm.blinks * 2);
    expect(calm.blinks).toBeLessThan(0.05);
  }
});

it('lo que vuela y deja de verse no se pinta, pero solo se quita de la escena con su bioma', () => {
  const { scene, go } = walking();
  const sprites = (): Sprite[] => (scene.layers.air.children as Container[]).flatMap((one) => one.children as Sprite[]);
  go(Biome.Forest, 1, true);
  const forest = sprites();
  expect(forest.some(({ alpha }) => alpha > 0)).toBe(true);
  for (let i = 0; i < 200; i++) {
    scene.time += 0.1;
    go(Biome.Forest, 1);
  }
  const all = sprites();
  expect(all.every(({ visible }) => visible)).toBe(true);
  // Some are not needed now, and the next ones to come in take them again.
  expect(all.some(({ alpha }) => alpha === 0)).toBe(true);
  go(Biome.Volcano, 1);
  expect(all.some(({ visible }) => visible)).toBe(true);
  go(Biome.Volcano, 3000);
  expect(all.some(({ visible }) => visible)).toBe(false);
  expect(sprites().some(({ visible, alpha }) => visible && alpha > 0)).toBe(true);
});

/** What the beast has walked, said by hand. */
function strolling() {
  const { scene, scenery } = walking();
  const beast = new Beast(scene, scenery);
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  const go = (biome: BiomeId, distance: number, anew = false): void => {
    w.distance = distance;
    const s = decodeSnapshot(encodeSnapshot(w));
    beast.draw(1 / 30, { a: s, b: s, t: 1, biome, anew } as FrameData, FRAME);
  };
  return { scene, scenery, beast, go };
}

it('las montañas del paso tienen su sitio en el terreno antes de que lleguen, entre lo que hay en él y el caparazón', () => {
  const { scene, scenery, beast } = strolling();
  const { children } = scene.layers.land;
  const { stand, shell } = scenery.grounds;
  const order = [stand, beast.mountains, shell].map((one) => children.indexOf(one));
  expect(order[0]).toBeGreaterThanOrEqual(0);
  expect(order).toEqual(order.toSorted((a, b) => a - b));
});

it('lo que la bestia anda a la vista se cruza, y lo que anduvo sin que nadie mirara, no', () => {
  const { scenery, go } = strolling();
  go(Biome.Forest, 1, true);
  go(Biome.Forest, 1.01);
  go(Biome.Volcano, 1.02);
  expect(scenery.crosses).toBe(true);
  // The tab was hidden for a while.
  go(Biome.Volcano, 30);
  expect(scenery.crosses).toBe(false);
  expect(scenery.cardAt(0)).toBe(BIOME_CARDS[Biome.Volcano]);
});

it('volver a conectar a mitad de una frontera no la termina de golpe, haya andado la bestia lo que haya andado', () => {
  for (const walked of [1.05, 0.2, 30]) {
    const { scenery, go } = strolling();
    const { crossing } = scenery.lands!;
    go(Biome.Forest, 1, true);
    go(Biome.Volcano, 1.01);
    go(Biome.Volcano, 1.04);
    const { border } = crossing;
    go(Biome.Volcano, walked, true);
    expect([scenery.crosses, crossing.behind, crossing.ahead]).toEqual([true, Biome.Forest, Biome.Volcano]);
    // As in any other frame.
    expect(border - crossing.border).toBeGreaterThan(0);
    expect(border - crossing.border).toBeLessThan(20);
    // And it ends as always.
    for (let i = 0; i < 1500; i++) go(Biome.Volcano, walked + i / 30);
    expect([scenery.crosses, scenery.cardAt(0)]).toEqual([false, BIOME_CARDS[Biome.Volcano]]);
  }
});

it('si al volver a conectar la bestia ya va por otra tierra, está en ella', () => {
  const { scenery, go } = strolling();
  go(Biome.Forest, 1, true);
  go(Biome.Volcano, 1.01);
  go(Biome.Ice, 1.02, true);
  expect([scenery.crosses, scenery.cardAt(0)]).toEqual([false, BIOME_CARDS[Biome.Ice]]);
});

it('otra partida no se cruza, esté la bestia donde esté; volver a empezar el camino en la misma, sí', () => {
  const { scenery, go } = strolling();
  go(Biome.Forest, 20, true);
  go(Biome.Volcano, 20.01);
  expect(scenery.crosses).toBe(true);
  // The land of the first one is still there, and the way starts again from the beginning.
  go(Biome.Volcano, 0);
  expect(scenery.crosses).toBe(true);
  go(Biome.Forest, 0.01, true);
  expect(scenery.crosses).toBe(false);
  expect(scenery.cardAt(0)).toBe(BIOME_CARDS[Biome.Forest]);
});
