import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Awakened,
  Building,
  Crop,
  Deed,
  EnemyKind,
  Feat,
  Guest,
  Leg,
  Phase,
  RUINS,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type FeatId,
  type GuestId,
  type PlayerView,
  type RunState,
  type Village,
} from '@ce/shared';
import { BUILDING_AT } from '../src/entities/inn.ts';
import { PLAYER_CARDS } from '../src/entities/player.ts';
import { HATS } from '../src/entities/worn.ts';
import { Herd } from '../src/render/herd.ts';
import { Honours, newHats } from '../src/render/honours.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { Lodgers } from '../src/render/lodgers.ts';
import { Meals } from '../src/render/meals.ts';
import { createDeed, type FrameData } from '../src/render/moment.ts';
import { FEET } from '../src/render/players.ts';
import { packedClips } from './packed.ts';
import './all-cards.ts';

const heard: string[] = [],
  from: Spot[] = [];
vi.mock('../src/sound/audio.ts', () => ({
  play: (cue: string, at: Spot) => {
    heard.push(cue);
    from.push(at);
  },
}));
interface Spot {
  x: number;
  y: number;
}

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
let scene: Scene,
  puffs: (Spot & { tint: number })[],
  sparks: (Spot & { vx?: number; vy: number; tint: number })[],
  lit: Spot[];
beforeEach(() => {
  heard.length = from.length = 0;
  [puffs, sparks, lit] = [[], [], []];
  const assets = { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name) };
  const fx = {
    add: (_: string, x: number, y: number, how: { vy: number; tint: number }) => sparks.push({ x, y, ...how }),
    puff: (x: number, y: number, tint: number) => puffs.push({ x, y, tint }),
    dark: 0,
  };
  const lights = { add: (x: number, y: number) => void lit.push({ x, y }) };
  scene = { assets, fx, layers: new Layers(), lights, time: 5, frame: 1 } as unknown as Scene;
});
/** The clips of which something is seen, and where. */
function pieces(): (Spot & { name: string; depth: number })[] {
  const names = (sprite: Sprite): string[] =>
    [...clips]
      .filter(([, { layers }]) => layers.body?.some((frame) => frame?.texture === sprite.texture))
      .map(([name]) => name);
  return scene.layers.crowd.all
    .filter(({ sprite }) => sprite.visible)
    .flatMap(({ sprite, depth }) => names(sprite).map((name) => ({ name, x: sprite.x, y: sprite.y, depth })));
}
const seen = (): string[] => pieces().map(({ name }) => name);
const village = (level: number, ...feats: FeatId[]): Village => ({
  ...RUINS,
  works: { [Building.Inn]: { level, given: [], relic: false } },
  feats,
});

describe('quien se queda en la posada', () => {
  const goes = (guest: GuestId): RunState['players'][number] => ({ guest }) as RunState['players'][number];
  const at = (level: number, isDark: boolean, ...guests: GuestId[]): string[] => {
    new Lodgers(scene, () => guests.map(goes)).draw(level, 0, isDark);
    return seen();
  };
  const carried = (names: string[], of: string): boolean => names.some((name) => name.startsWith(`guest.${of}`));

  it('son los que ya se hospedan allí y no van con nadie', () => {
    const first = at(1, false).filter((name) => name.startsWith('player.rest'));
    expect(first).toHaveLength(2);
  });
  it('con todos de viaje, en la puerta no queda nadie', () => {
    const all = at(2, false, Guest.Singer, Guest.Muleteer, Guest.Goatherd, Guest.Glutton);
    expect(all.some((name) => name.startsWith('player.') || carried([name], ''))).toBe(false);
  });
  it('cada uno espera en su sitio, a un lado de la puerta, con lo suyo encima', () => {
    at(2, false);
    const all = pieces(),
      bodies = all.filter(({ name }) => name.startsWith('player.rest'));
    expect(new Set(bodies.map(({ x }) => x)).size).toBe(4);
    for (const { x, y, depth } of bodies) {
      expect(Math.abs(x - BUILDING_AT.x)).toBeGreaterThan(40);
      expect(depth).toBe(y);
      const own = all.filter((one) => one.name.startsWith('guest.') && one.x === x);
      expect(own.length).toBeGreaterThan(1);
      expect(new Set(own.map((one) => one.depth > depth)).size).toBe(own.some((one) => one.depth < depth) ? 2 : 1);
    }
    // What goes on their back is behind them, and there is at least one of those.
    expect(
      all.some(
        ({ name, x, depth }) => name.startsWith('guest.') && bodies.some((one) => one.x === x && depth < one.depth),
      ),
    ).toBe(true);
  });
  it('se van de allí en cuanto alguien viaja como ellos, y todos al esconder la posada', () => {
    const players = [goes(Guest.Usual)],
      lodgers = new Lodgers(scene, () => players);
    const standing = (): number => seen().filter((name) => name.startsWith('player.rest')).length;
    lodgers.draw(2, 0, false);
    expect(standing()).toBe(4);
    players[0] = goes(Guest.Goatherd);
    lodgers.draw(2, 0, false);
    expect(standing()).toBe(3);
    lodgers.hide();
    expect(seen()).toEqual([]);
  });
  it('el gato está desde el segundo nivel: de día duerme, y con el farol encendido se sienta', () => {
    expect(at(1, false).some((name) => name.startsWith('cat.'))).toBe(false);
    expect(at(2, false)).toContain('cat.asleep');
    scene.layers = new Layers();
    expect(at(2, true)).toContain('cat.sits');
  });
});

/** What is seen in a moment of a game where the players are like that. */
function moment(players: Partial<PlayerView>[], more: Partial<FrameData> = {}, leg: number = Leg.Road): FrameData {
  const w = Object.assign(new World(1), { phase: Phase.Playing });
  players.forEach((_, id) => w.addPlayer(id));
  const s = decodeSnapshot(encodeSnapshot(w));
  players.forEach((change, i) => Object.assign(s.players[i], change));
  const mine = { moving: false, dashT: 0, deed: createDeed() };
  return { a: s, b: Object.assign(s, { leg }), t: 1, me: 9, x: 0, y: 0, mine, village: RUINS, ...more } as FrameData;
}

const MOVES = { moving: true, dashT: 0, deed: createDeed() };
describe('lo que se le ve a quien come', () => {
  it('cada bocado se ve una vez, y los de antes de entrar, ninguna', () => {
    const meals = new Meals(scene),
      // The snapshot says how long ago it was, and here time does not pass.
      eats = (age: number): FrameData => moment([{ deed: Deed.Eat, deedCrop: Crop.Corn, deedAge: age }]);
    meals.draw(moment([{}]));
    expect(puffs).toHaveLength(0);
    for (const age of [0, 1, 2, 9]) meals.draw(eats(age));
    expect(puffs).toHaveLength(1);
    meals.draw(eats(1));
    expect(puffs).toHaveLength(2);
    const late = new Meals(scene);
    late.draw(eats(20));
    expect(puffs).toHaveLength(2);
  });
  it('quien corre suelta chispas mientras anda, y quien ha caído, ninguna', () => {
    const meals = new Meals(scene);
    const go = (change: Partial<PlayerView>): number => {
      sparks.length = 0;
      for (let i = 0; i < 30; i++) {
        scene.time += 1 / 60;
        meals.draw(moment([{ run: 60, moving: true, ...change } as Partial<PlayerView>]));
      }
      return sparks.length;
    };
    expect(go({})).toBeGreaterThan(5);
    expect(go({ moving: false })).toBe(0);
    expect(go({ downed: true })).toBe(0);
    lit.length = 0;
    expect(go({ absent: true })).toBe(0);
    expect(lit).toEqual([]);
  });
  it('quien corre da luz donde está, y las chispas suben de sus pies', () => {
    const meals = new Meals(scene),
      runs = { run: 60, moving: true } as Partial<PlayerView>;
    for (let i = 0; i < 12; i++) {
      scene.time += 1 / 60;
      // This player is where this page says, and not where the server last saw them.
      meals.draw(
        moment(
          [
            { ...runs, x: -300 },
            { ...runs, x: 200, y: 7 },
          ],
          { me: 0, x: 50, y: 7, mine: MOVES },
        ),
      );
    }
    expect(lit.slice(0, 2).map(({ x }) => x)).toEqual([50, 200]);
    expect(lit[0].y).toBe(7);
    for (const { x, y, vy } of sparks) {
      expect(Math.min(Math.abs(x - 50), Math.abs(x - 200))).toBeLessThanOrEqual(4);
      expect(y).toBeLessThanOrEqual(7);
      expect(vy).toBeLessThan(0);
    }
  });
  it('lo que protege se ve hasta que para el golpe, y entonces se rompe y suena', () => {
    const meals = new Meals(scene),
      rinds = (): number => seen().filter((name) => name === 'rind.guards').length;
    meals.draw(moment([{ x: 0, y: 0, guarded: true }]));
    expect(rinds()).toBe(1);
    expect(heard).toEqual([]);
    meals.draw(moment([{ x: 0, y: 0, guarded: false }]));
    meals.draw(moment([{ x: 0, y: 0, guarded: false }]));
    expect(rinds()).toBe(0);
    expect(heard).toEqual(['guardBreaks']);
    expect(from[0]).toMatchObject({ x: 0, y: 0 });
  });
  it('a quien cae o se va con ella no se le rompe', () => {
    for (const gone of [{ downed: true }, { absent: true }]) {
      const meals = new Meals(scene);
      meals.draw(moment([{ guarded: true }]));
      meals.draw(moment([{ guarded: true, ...gone }]));
      meals.draw(moment([gone]));
      expect(seen()).not.toContain('rind.guards');
    }
    expect([heard, puffs]).toEqual([[], []]);
  });
  it('da vueltas alrededor: por delante cuando pasa más cerca, y por detrás cuando pasa más lejos', () => {
    const meals = new Meals(scene),
      around: { x: number; y: number; depth: number }[] = [];
    for (let i = 0; i < 40; i++) {
      scene.time += 0.05;
      meals.draw(moment([{ x: 0, y: 0, guarded: true }]));
      around.push(pieces().find(({ name }) => name === 'rind.guards')!);
    }
    const near = around.reduce((a, b) => (b.y > a.y ? b : a)),
      far = around.reduce((a, b) => (b.y < a.y ? b : a));
    expect(near.y - far.y).toBeGreaterThan(8);
    expect(Math.max(...around.map(({ x }) => x))).toBeGreaterThan(12);
    expect([near.depth > FEET, far.depth < FEET]).toEqual([true, true]);
    // With little movement, it stays still.
    Object.assign(scene, { calm: true });
    const still = [1, 2].map(() => {
      scene.time += 0.4;
      meals.draw(moment([{ x: 0, y: 0, guarded: true }]));
      return pieces().find(({ name }) => name === 'rind.guards')!.x;
    });
    expect(still[0]).toBe(still[1]);
  });
  it('de quien se va de la partida no queda nada en el suelo', () => {
    const meals = new Meals(scene);
    meals.draw(moment([{}, { guarded: true }]));
    expect(seen()).toContain('rind.guards');
    meals.draw(moment([{}]));
    expect(seen()).not.toContain('rind.guards');
  });
});

describe('lo que sigue al cabrero', () => {
  const { Usual, Goatherd } = Guest;
  let players: RunState['players'];
  /** As whom each one goes, in the order of their seats. */
  const go = (...guests: GuestId[]): void =>
    void (players = guests.map((guest, id) => ({ id, guest })) as RunState['players']);
  const herding = (): Herd => new Herd(scene, () => players);
  beforeEach(() => go(Usual, Goatherd));
  /** Those awakened plants and a tick, with somebody close and the goatherd further. */
  const night = (...kinds: EnemyKind[]): FrameData => {
    const f = moment([
      { x: 20, y: 0 },
      { x: 120, y: 0 },
    ]);
    const enemies = new Map(kinds.map((kind, id) => [id, { id, kind, x: -40, y: 0 }]));
    return Object.assign(f, { b: Object.assign(f.b, { enemies }) });
  };

  it('suena una vez por cada planta, y deja un rastro hacia él mientras lo siguen', () => {
    const herd = herding();
    const f = night(Awakened.Corn, Awakened.Chili, EnemyKind.Tick);
    for (let i = 0; i < 30; i++) {
      scene.time += 1 / 60;
      herd.draw(f);
    }
    expect(heard).toEqual(['bell', 'bell']);
    expect(sparks.length).toBeGreaterThan(6);
  });
  it('el rastro sale de la planta hacia él y del color de quien la lleva', () => {
    const herd = herding(),
      walk = (f: FrameData): void => {
        sparks.length = 0;
        for (let i = 0; i < 30; i++) {
          scene.time += 1 / 60;
          herd.draw(f);
        }
      };
    walk(night(Awakened.Corn));
    expect(new Set(sparks.map(({ tint }) => tint))).toEqual(new Set([PLAYER_CARDS[1].color]));
    expect(puffs.map(({ tint }) => tint)).toEqual([PLAYER_CARDS[1].color]);
    for (const { x, vx } of sparks) {
      expect(x).toBeGreaterThan(-40);
      expect(x).toBeLessThan(0);
      expect(vx).toBeGreaterThan(0);
    }
    // This player is where this page says: on the other side.
    walk({ ...night(Awakened.Corn), me: 1, x: -150, y: 0 });
    for (const { vx } of sparks) expect(vx).toBeLessThan(0);
    // Once it is beside them there is no way left to show.
    walk({ ...night(Awakened.Corn), me: 1, x: -20, y: 0 });
    expect(sparks).toEqual([]);
  });
  it('si todavía no se ve desde donde está él, el cencerro espera a que se vea', () => {
    const herd = herding(),
      f = night(Awakened.Corn),
      plant = f.b.enemies.get(0)!;
    plant.y = 220;
    herd.draw(f);
    expect(heard).toEqual([]);
    plant.y = 100;
    herd.draw(f);
    herd.draw(f);
    expect(heard).toEqual(['bell']);
  });
  it('sin cabrero no se ve ni se oye nada, y si deja de seguirlo y vuelve, suena otra vez', () => {
    const herd = herding();
    go(Usual, Usual);
    herd.draw(night(Awakened.Corn));
    expect(heard).toEqual([]);
    for (const guest of [Goatherd, Usual, Goatherd]) {
      go(Usual, guest);
      herd.draw(night(Awakened.Corn));
    }
    expect(heard).toEqual(['bell', 'bell']);
  });
});

describe('ganar un sombrero', () => {
  const told: { crowns: [readonly FeatId[] | null, number][]; said: string[] } = { crowns: [], said: [] };
  let honours: Honours;
  beforeEach(() => {
    told.crowns.length = told.said.length = 0;
    honours = new Honours(scene, {
      crown: (hats, count) => void told.crowns.push([hats, count]),
      say: (text) => told.said.push(text) > 0,
    });
  });
  const four = [{ x: 0 }, { x: 20 }, { x: 40 }, { x: 60 }];
  const pass = (
    seconds: number,
    now: Village,
    leg: number = Leg.Village,
    players: Partial<PlayerView>[] = four,
  ): void => {
    for (let i = 0; i < seconds * 60; i++) {
      scene.time += 1 / 60;
      honours.draw(moment(players, { village: now }, leg));
    }
  };

  it('solo es nuevo lo que no estaba al abrir la página', () => {
    expect(newHats(null, village(2, Feat.Queen))).toEqual([]);
    expect(newHats(village(2, Feat.Queen), village(2, Feat.Queen, Feat.Late))).toEqual([Feat.Late]);
    // Until the second level of the inn there is none, and with it come all at once.
    expect(newHats(village(1, Feat.Queen), village(1, Feat.Queen, Feat.Late))).toEqual([]);
    expect(newHats(village(1, Feat.Queen, Feat.Late), village(2, Feat.Queen, Feat.Late))).toHaveLength(2);
  });

  it('el huerto del menú, donde aún no hay pueblo, no hace nuevos los que el grupo ya tenía', () => {
    honours.draw(moment([{ x: 0 }], { me: -1, village: RUINS }, Leg.Road));
    pass(8, village(2, Feat.Queen));
    expect(heard).toEqual([]);
    expect(honours.take(village(2, Feat.Queen))).toEqual([]);
  });

  it('brota, se hincha, se abre y cae en cada cabeza, con un sonido en cada paso y su nombre una vez', () => {
    pass(1, village(2), Leg.Pass);
    pass(8, village(2, Feat.Queen));
    expect(heard).toEqual(['hatSprouts', 'hatSwells', 'hatOpens', 'hatLands', 'hatLands', 'hatLands', 'hatLands']);
    expect(told.said).toEqual([HATS[Feat.Queen].name]);
    honours.crown();
    expect(told.crowns).toEqual([1, 2, 3, 4, 4].map((count) => [[Feat.Queen], count]));
    expect(seen()).toEqual([]);
  });

  /** Until the first hat is in the air. */
  const until = (isSeen: () => boolean, players: Partial<PlayerView>[] = four, more: Partial<FrameData> = {}): void => {
    pass(1, village(2), Leg.Pass);
    for (let i = 0; i < 600 && !isSeen(); i++) {
      scene.time += 1 / 60;
      honours.draw(moment(players, { village: village(2, Feat.Queen), ...more }, Leg.Village));
    }
    expect(isSeen()).toBe(true);
  };
  const plant = (): Spot & { depth: number } => pieces().find(({ name }) => name === 'honour.grows')!,
    hat = (): (Spot & { depth: number }) | undefined => pieces().find(({ name }) => name.startsWith('hat.'));

  it('brota al lado de quien está más cerca de los demás, y lejos de lo que está construido', () => {
    // The three on the left are together, and one is far.
    const team = [
      { x: 560, y: 90 },
      { x: 600, y: 90 },
      { x: 640, y: 90 },
      { x: 760, y: 90 },
    ];
    until(() => plant() !== undefined, team);
    expect(Math.abs(plant().x - 640)).toBe(30);
    expect([plant().y, from[0].x]).toEqual([90 + FEET, plant().x]);
    // Beside the inn it is on the other side.
    for (const [side, x] of [
      [-1, BUILDING_AT.x - 40],
      [1, BUILDING_AT.x + 40],
    ]) {
      honours = new Honours(scene, { crown() {}, say: () => true });
      scene.layers = new Layers();
      until(() => plant() !== undefined, [{ x, y: BUILDING_AT.y }]);
      expect(Math.sign(plant().x - x)).toBe(side);
    }
  });

  it('el sombrero salta por encima, por delante de todos, y cae en la cabeza de quien juega donde esté', () => {
    const at = { me: 0, x: 90, y: 20 };
    until(() => hat() !== undefined, [{ x: -200, y: 0 }], at);
    const start = hat()!,
      way: Spot[] = [];
    for (; hat(); scene.time += 1 / 60) {
      way.push(hat()!);
      expect(hat()!.depth).toBeGreaterThan(Math.max(plant().y, 20 + FEET));
      honours.draw(moment([{ x: -200, y: 0 }], { village: village(2, Feat.Queen), ...at }, Leg.Village));
    }
    expect(Math.abs(way.at(-1)!.x - 90)).toBeLessThan(Math.abs(start.x - 90));
    expect(Math.min(...way.map(({ y }) => y))).toBeLessThan(Math.min(start.y, way.at(-1)!.y));
    expect(puffs.at(-1)).toMatchObject({ x: 90 });
    expect(from.at(-1)).toEqual({ x: 90, y: 20 });
  });

  it('si la bestia se va a medias no queda nada a la vista, y a quien acaba de llegar no se le corta la paz', () => {
    until(() => hat() !== undefined);
    honours.draw(moment(four, { village: village(2, Feat.Queen) }, Leg.Road));
    expect(seen()).toEqual([]);
    expect(told.crowns).toEqual([[null, 0]]);
    // It is not told again while nothing has happened.
    honours.draw(moment(four, { village: village(2, Feat.Queen) }, Leg.Road));
    expect(told.crowns).toHaveLength(1);
  });

  it('espera un rato de calma desde lo último que se ganó, y a que haya alguien', () => {
    pass(3, village(2));
    pass(1, village(2, Feat.Queen));
    expect(heard).toEqual([]);
    pass(4, village(2, Feat.Queen), Leg.Village, [{ absent: true }]);
    expect(heard).toEqual([]);
    pass(0.1, village(2, Feat.Queen));
    expect(heard).toEqual(['hatSprouts']);
  });

  it('dos a la vez son una planta con dos flores, y se reparten', () => {
    pass(1, village(2), Leg.Pass);
    pass(8, village(2, Feat.Queen, Feat.Late));
    expect(heard.filter((cue) => cue === 'hatSprouts')).toHaveLength(1);
    expect(told.said).toEqual([`${HATS[Feat.Queen].name} y ${HATS[Feat.Late].name}`]);
    expect(told.crowns.at(-1)).toEqual([[Feat.Queen, Feat.Late], 4]);
  });

  it('espera al pueblo, y al irse cada uno vuelve a llevar el suyo', () => {
    pass(1, village(2), Leg.Pass);
    pass(5, village(2, Feat.Queen), Leg.Pass);
    expect(heard).toEqual([]);
    pass(8, village(2, Feat.Queen));
    pass(1, village(2, Feat.Queen), Leg.Road);
    expect(told.crowns.at(-1)).toEqual([null, 0]);
    // It does not bloom again, and the next one is also told.
    heard.length = 0;
    pass(8, village(2, Feat.Queen));
    expect(heard).toEqual([]);
    pass(8, village(2, Feat.Queen, Feat.Late));
    expect(told.said).toEqual([HATS[Feat.Queen].name, HATS[Feat.Late].name]);
  });

  it('los de la última etapa quedan para el árbol del final, que los cuenta una sola vez', () => {
    pass(1, village(2), Leg.Road);
    pass(1, village(2, Feat.Queen), Leg.Return);
    const won = village(2, Feat.Queen, Feat.Journey, Feat.Late);
    vi.stubGlobal('document', {
      createElement: () => ({ getContext: () => ({ drawImage() {}, fillRect() {} }) }),
    });
    expect(honours.take(won).map(({ name }) => name)).toEqual(
      [Feat.Queen, Feat.Journey, Feat.Late].map((hat) => HATS[hat].name),
    );
    vi.unstubAllGlobals();
    expect(honours.take(won)).toEqual([]);
    pass(8, won);
    expect(heard).toEqual([]);
  });

  it('a quien no está no le cae ninguno, y los demás no esperan por él', () => {
    pass(1, village(2), Leg.Pass);
    pass(8, village(2, Feat.Queen), Leg.Village, [{ x: 0 }, { x: 20, absent: true }, { x: 40 }]);
    expect(heard.filter((cue) => cue === 'hatLands')).toHaveLength(2);
  });
});
