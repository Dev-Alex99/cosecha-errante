import { Container, Sprite, Texture, TextureSource } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import {
  BUILDINGS,
  Biome,
  Building,
  Crop,
  USUAL_SEEDS,
  type BiomeId,
  type BuildingId,
  type Seeds,
  type Village,
  type Works,
} from '@ce/shared';
import { clipsOf, type Assets, type ClipArt } from '../src/art/atlas.ts';
import { BUILDING_CARDS } from '../src/entities/buildings.ts';
import { INN } from '../src/entities/inn.ts';
import { Arrives, RAISED } from '../src/epilogue/arrives.ts';
import { Falls } from '../src/epilogue/falls.ts';
import { peopleOf } from '../src/epilogue/last.ts';
import { ARRIVES, FALLS, SCRIPTS } from '../src/epilogue/script.ts';
import { DEEP, GROUND, stretchesOf } from '../src/hill/country.ts';
import { dawnOf } from '../src/epilogue/lands.ts';
import { OF_THE_HILL } from '../src/sound/entrance.ts';
import { PACKED } from './packed.ts';

/** Every drawing, each pack in a picture of its own: that is how it is known which one is seen. */
const packs = Object.entries(PACKED).map(
  ([pack, written]) => [pack, clipsOf(new TextureSource({ width: 2048, height: 2048 }), written)] as const,
);
const PX = new Texture({ source: new TextureSource({ width: 4, height: 4 }) });
/** `without`: packs that have not arrived. */
function assetsOf(without: readonly string[] = []): { assets: Assets; namesOf: (texture: Texture) => string[] } {
  const clips = new Map<string, ClipArt>(
    packs.flatMap(([pack, all]) =>
      [...all].map(([name, art]): [string, ClipArt] => [name, without.includes(pack) ? { ...art, layers: {} } : art]),
    ),
  );
  const frames = [...clips].flatMap(([name, { layers }]) =>
    Object.values(layers).flatMap((all) => all.flatMap((frame) => (frame ? [{ name, texture: frame.texture }] : []))),
  );
  return {
    assets: { sprite: () => PX, clip: (name: string) => clips.get(name)! } as unknown as Assets,
    namesOf: ({ source, frame: { x, y, width, height } }) =>
      frames.flatMap(({ name, texture: { source: from, frame } }) =>
        source === from &&
        x >= frame.x &&
        y >= frame.y &&
        x + width <= frame.x + frame.width &&
        y + height <= frame.y + frame.height
          ? [name]
          : [],
      ),
  };
}
const ALL = assetsOf();

interface Seen {
  names: string[];
  x: number;
  y: number;
}
function seenIn(at: Container, namesOf = ALL.namesOf, out: Seen[] = []): Seen[] {
  if (!at.visible) return out;
  if (at instanceof Sprite && at.texture !== PX && at.texture !== Texture.EMPTY)
    out.push({ names: namesOf(at.texture), x: at.x, y: at.y });
  for (const child of at.children) seenIn(child, namesOf, out);
  return out;
}
const named = (all: Seen[], name: string): Seen[] =>
  all.filter(({ names }) => names.some((one) => one.startsWith(name)));

const works = (levels: Partial<Record<BuildingId, number>>): Village => ({
  v: 1,
  relics: [],
  works: Object.fromEntries(
    Object.entries(levels).map(([id, level]): [string, Works] => [id, { level, given: [], relic: false }]),
  ),
});
const BUILT = works({
  [Building.Granary]: 2,
  [Building.Workshop]: 1,
  [Building.Lookout]: 1,
  [Building.Seedhouse]: 1,
  [Building.Inn]: 1,
});
const COLORS = [0x86c8ff, 0xf6c85a, 0xffffff, 0x2f4fa8];

const wins = (village = BUILT, biome: BiomeId = Biome.Forest, { assets } = ALL, people = 4, calm = false): Arrives =>
  new Arrives(assets, calm, peopleOf(COLORS.slice(0, people)), USUAL_SEEDS, biome, village);
const loses = (biome: BiomeId = Biome.Forest, { assets } = ALL, people = 4, seeds: Seeds = USUAL_SEEDS): Falls =>
  new Falls(assets, false, peopleOf(COLORS.slice(0, people)), seeds, biome);
const at = (one: Arrives | Falls, time: number, name = ''): Seen[] => {
  one.draw(time, 1280, 720);
  const all = seenIn(one.root);
  return name ? named(all, name) : all;
};
const ENDS = 6.5,
  LANDS = [
    [Biome.Forest, 'lawn.grass', 'sleeper.wood'],
    [Biome.Volcano, 'floor.cinders', 'sleeper.fire'],
    [Biome.Ice, 'floor.drifts', 'sleeper.ice'],
  ] as const;

describe('lo que se ve cuando la bestia llega', () => {
  it('se para, se echa de delante atrás y la hierba la tapa hasta ser una colina', () => {
    const one = wins();
    const heart = (time: number): number => at(one, time, 'heart.beat')[0].y;
    expect(heart(ARRIVES.rear[1] + 0.1) - heart(ARRIVES.halts + 0.1)).toBeGreaterThan(90);
    expect(at(one, ARRIVES.grows[0] - 0.1, 'colossus.slope')).toEqual([]);
    expect(at(one, ENDS, 'colossus.slope').length).toBeGreaterThan(15);
    expect(at(one, ENDS, 'colossus.mound').length).toBeGreaterThan(5);
  });

  it('encima amanece lo que el grupo ha levantado en el pueblo, con el nivel de cada cosa, y quien lo habita', () => {
    const one = wins();
    expect(at(one, ARRIVES.builds - 0.1, 'granary.')).toEqual([]);
    for (const name of [
      'granary.second',
      'workshop.first',
      'lookout.first',
      'seedhouse.first',
      'inn.first',
      'neighbour.',
    ])
      expect([name, at(one, ENDS, name).length > 0]).toEqual([name, true]);
    for (const name of ['granary.first', 'granary.third', 'granary.ruin'])
      expect([name, at(one, ENDS, name).length]).toEqual([name, 0]);
  });

  it('sin nada levantado queda la colina con el corazón, los bancales y los faroles, y nadie más', () => {
    const one = wins(works({}));
    for (const name of ['heart.beat', 'corn.', 'pumpkin.', 'chili.', 'land.lit'])
      expect([name, at(one, ENDS, name).length > 0]).toEqual([name, true]);
    for (const name of ['granary.', 'workshop.', 'lookout.', 'neighbour.']) expect(at(one, ENDS, name)).toEqual([]);
  });

  it('un edificio se ve igual que en el pueblo en cada nivel', () => {
    for (const [id, { stages }] of Object.entries(RAISED)) {
      const building = Number(id) as BuildingId;
      expect(stages).toHaveLength(BUILDINGS[building].levels.length);
      // The card of the inn has only its ruin until what raises it comes.
      const all = building === Building.Inn ? INN.raised.stages : BUILDING_CARDS[building].stages;
      expect(stages).toEqual(all.slice(1).map(({ clip }) => clip));
    }
  });
});

describe('lo que se ve cuando la bestia cae', () => {
  it('cede primero de delante y después de detrás', () => {
    const one = loses();
    const [back, front] = [-104, 186];
    const lantern = (time: number, x: number): number => at(one, time, 'land.l').find((s) => s.x === x)!.y;
    const fallen = (time: number, x: number): number => lantern(time, x) - lantern(FALLS.halts - 0.05, x);
    expect(fallen(FALLS.front[1], front)).toBeGreaterThan(70);
    expect(fallen(FALLS.front[1], back)).toBeLessThan(40);
    expect(fallen(FALLS.rear[1] + 0.5, back)).toBeGreaterThan(90);
  });

  it('los faroles se apagan uno a uno, y al final queda un brote', () => {
    const one = loses();
    const lit = (time: number): number => at(one, time, 'land.lit').length;
    const { darkens, every, sprouts } = FALLS;
    expect([0, 1, 2, 3, 4].map((i) => lit(darkens - 0.05 + i * every))).toEqual([4, 3, 2, 1, 0]);
    const green = (time: number): number => at(one, time, 'corn.sprout').length;
    expect(green(sprouts + 0.2)).toBe(green(sprouts - 0.1) + 1);
  });

  it('nunca se convierte en colina', () => {
    const one = loses();
    for (let time = 0; time < SCRIPTS.lost.lasts; time += 0.25)
      for (const name of ['colossus.slope', 'colossus.mound']) expect(at(one, time, name)).toEqual([]);
  });
});

describe('las dos escenas del final', () => {
  it('encima crecen los tres cultivos que llevaron, y el brote que queda es de uno de ellos', () => {
    // Without anybody, whose shadow is the one of the corn.
    const grownWith = (seeds?: Seeds): string[][] =>
      [
        loses(Biome.Forest, ALL, 0, seeds),
        new Arrives(ALL.assets, false, [], seeds ?? USUAL_SEEDS, Biome.Forest, BUILT),
      ].map((one) => ['corn.', 'chili.', 'pumpkin.', 'onion.'].filter((name) => at(one, ENDS, name).length > 0));
    const usual = ['corn.', 'chili.', 'pumpkin.'],
      others = ['chili.', 'pumpkin.', 'onion.'];
    expect(grownWith()).toEqual([usual, usual]);
    expect(grownWith([Crop.Onion, Crop.Chili, Crop.Pumpkin])).toEqual([others, others]);
  });

  it.each(LANDS)('en la tierra %i se ve la suya, con la que se quedó allí', (biome, ground, far) => {
    for (const one of [wins(BUILT, biome), loses(biome)]) {
      const all = at(one, 2);
      for (const name of [ground, far]) expect([name, named(all, name).length > 0]).toEqual([name, true]);
      const others = LANDS.filter(([, other]) => other !== ground).flatMap(([, other, stayed]) => [other, stayed]);
      expect(others.flatMap((name) => named(all, name))).toEqual([]);
    }
  });

  it.each([1, 2, 3, 4])('con %i se ve a esos, y a cada uno en su sitio', (people) => {
    for (const one of [wins(BUILT, Biome.Forest, ALL, people), loses(Biome.Forest, ALL, people)]) {
      const last = named(at(one, 4.95), 'player.');
      expect(new Set(last.map(({ x }) => x)).size).toBe(people);
    }
  });

  it('cada momento se ve igual venga de donde venga, y nada está en ninguna parte', () => {
    for (const [make, lasts] of [
      [wins, 7],
      [loses, 5],
    ] as const) {
      const times = Array.from({ length: lasts * 10 }, (_, i) => i / 10);
      const one = make(),
        other = make();
      const draw = (scene: Arrives | Falls, time: number): string => {
        scene.draw(time, 1280, 720);
        return JSON.stringify(seenIn(scene.root, ({ frame: { x, y } }) => [`${x} ${y}`]));
      };
      const forwards = times.map((time) => draw(one, time));
      const backwards = times.toReversed().map((time) => draw(other, time));
      expect(backwards.toReversed()).toEqual(forwards);
      expect(forwards.join('')).not.toMatch(/null|NaN/);
    }
  });

  it('sin los dibujos del pueblo se ve todo lo demás', () => {
    const poor = assetsOf(['village']);
    const one = wins(BUILT, Biome.Forest, poor);
    one.draw(ENDS, 1280, 720);
    expect(seenIn(one.root, poor.namesOf).length).toBeGreaterThan(40);
    for (const name of ['granary.', 'neighbour.']) expect(named(seenIn(one.root, poor.namesOf), name)).toEqual([]);
  });

  it('quien pide menos movimiento no ve temblar nada', () => {
    const blow = SCRIPTS.won.blows[0][0];
    /** Whether the camera goes only to one side. */
    const isSmooth = (calm: boolean): boolean => {
      const one = wins(BUILT, Biome.Forest, ALL, 4, calm);
      const places = Array.from({ length: 12 }, (_, i) => {
        one.draw(blow + i / 60, 1280, 720);
        return one.root.x;
      });
      return places.every((x, i) => i === 0 || x >= places[i - 1]);
    };
    expect([isSmooth(true), isSmooth(false)]).toEqual([true, false]);
  });
});

describe('el suelo de las tierras', () => {
  const column = (at: number): number => ((at % GROUND) + GROUND) % GROUND;

  it.each(LANDS)('el de la %i no tiene costuras, y lo que destaca no sale siempre a la misma distancia', (biome) => {
    const { winds, ends = DEEP } = dawnOf(biome),
      all = stretchesOf(winds);
    for (const [from, to] of all) {
      expect(Math.min(from, to)).toBeGreaterThanOrEqual(0);
      expect(Math.max(from, to)).toBeLessThanOrEqual(GROUND);
      expect(from).not.toBe(to);
    }
    // Each one starts in the column where the last one ended, also when it starts again.
    for (const [i, [, to]] of all.entries()) expect(column(to)).toBe(column(all[(i + 1) % all.length][0]));
    const inMiddle: number[] = [];
    let x = 0;
    for (const [from, to] of all) {
      const middle = GROUND / 2;
      if (Math.min(from, to) < middle && Math.max(from, to) > middle) inMiddle.push(x + Math.abs(middle - from));
      x += Math.abs(to - from);
    }
    const apart = new Set(inMiddle.slice(1).map((one, i) => one - inMiddle[i]));
    // Of the grass nothing stands out.
    expect(apart.size > 2).toBe(biome !== Biome.Forest);
    // Further down it does, all in the same row, so the other two end before.
    expect(ends < DEEP).toBe(biome !== Biome.Forest);
  });
});

describe('sus guiones', () => {
  it.each(Object.entries(SCRIPTS))('%s: las frases se leen, y todo pasa antes de que acabe', (_, script) => {
    const { lasts, words, cues, blows, stills } = script;
    let last = 0;
    for (const [from, to, text] of words) {
      expect(from).toBeGreaterThanOrEqual(last);
      expect(to - from).toBeGreaterThan(Math.max(1.2, text.length / 20));
      last = to;
    }
    expect(last).toBeLessThan(lasts);
    const times = cues.map(([at]) => at);
    expect(times).toEqual(times.toSorted((a, b) => a - b));
    for (const time of [...times, ...blows.map(([at]) => at), ...stills.map(([at]) => at)])
      expect(time).toBeLessThan(lasts);
    for (const [, sound] of cues) expect(OF_THE_HILL).toHaveProperty(sound);
    // Two pictures, and the last one says how it ended.
    expect(stills).toHaveLength(2);
    const [from, to] = words.at(-1)!;
    expect(stills[1][0]).toBeGreaterThan(from);
    expect(stills[1][0]).toBeLessThan(to);
  });
});
