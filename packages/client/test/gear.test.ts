import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  Feat,
  Crop,
  Guest,
  Phase,
  UPGRADES,
  Upgrade,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type FeatId,
  type GuestId,
  type PlayerView,
  type RunState,
  type UpgradeId,
} from '@ce/shared';
import type { BiomeCard } from '../src/entities/biomes/biome.ts';
import { PLAYER_CARDS } from '../src/entities/player.ts';
import { HATS, WORN, wornBy } from '../src/entities/worn.ts';
import { createStance } from '../src/render/clips.ts';
import type { Figure } from '../src/render/figure.ts';
import { Gear } from '../src/render/gear.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { createDeed, loadOf, type FrameData } from '../src/render/moment.ts';
import { Players } from '../src/render/players.ts';
import { packedClips } from './packed.ts';
import './all-cards.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const { SlowFire, OakSling, HardGrain, Barrow } = Upgrade;
const has = (id: number, ...upgrades: UpgradeId[]): RunState['players'][number] => ({
  id,
  upgrades,
  offer: [],
  vote: null,
  road: null,
  ready: false,
  guest: Guest.Usual,
  hat: null,
});
const goes = (id: number, guest: GuestId, ...upgrades: UpgradeId[]): RunState['players'][number] => ({
  ...has(id, ...upgrades),
  guest,
});

let scene: Scene, players: Players, gear: Gear;
beforeEach(() => {
  const assets = { sprite: () => Texture.EMPTY, clip: (name: string) => clips.get(name) };
  const nothing = { add() {}, puff() {}, dark: 0 };
  scene = { assets, layers: new Layers(), lights: nothing, fx: nothing, time: 5, frame: 1 } as unknown as Scene;
  players = new Players(scene, { cardAt: () => ({ bright: false }) as BiomeCard });
  gear = new Gear(scene);
  players.gear = gear;
});

/** Where somebody aims to be seen from there. */
const FRONT = Math.PI / 2,
  BACK = -Math.PI / 2;

/** The pieces that are seen, with where they are and what they are in front of. */
interface Piece {
  name: string;
  x: number;
  y: number;
  flip: number;
  alpha: number;
  isOver: boolean;
}
function draw(changes: Partial<PlayerView>[], aim = 0, at = { x: 0, y: 0 }): Piece[] {
  const w = Object.assign(new World(1), { phase: Phase.Playing });
  changes.forEach((_, id) => w.addPlayer(id));
  const s = decodeSnapshot(encodeSnapshot(w));
  changes.forEach((change, i) => Object.assign(s.players[i], change));
  const { loadT, load } = s.players[0];
  const mine = { moving: false, dashT: 0, deed: createDeed(), load: loadOf({ loadT, load }) };
  scene.frame++;
  players.draw({ a: s, b: s, t: 1, me: 0, ...at, aim, mine } as unknown as FrameData);
  const seen = scene.layers.crowd.all.filter(({ sprite }) => sprite.visible);
  const nameOf = ({ texture }: Sprite, prefix: string): string | undefined => {
    for (const [name, { layers }] of clips)
      if (name.startsWith(prefix) && layers.body?.some((frame) => frame?.texture === texture)) return name;
    return undefined;
  };
  const bodies = seen.filter(({ sprite }) => nameOf(sprite, 'player.') && !nameOf(sprite, 'player.mark'));
  return seen.flatMap(({ sprite, depth }) => {
    const name =
      nameOf(sprite, 'gear.') ?? nameOf(sprite, 'guest.') ?? nameOf(sprite, 'hat.') ?? nameOf(sprite, 'barrow.');
    if (!name) return [];
    const under = bodies.reduce((a, b) => (Math.abs(b.sprite.x - sprite.x) < Math.abs(a.sprite.x - sprite.x) ? b : a));
    const { x, y, alpha, scale } = sprite;
    return [{ name, x, y, flip: Math.sign(scale.x), alpha, isOver: depth > under.depth }];
  });
}
const names = (pieces: Piece[]): string[] => pieces.map(({ name }) => name).toSorted();

describe('lo que alguien lleva encima de lo que hace el taller', () => {
  it('se ve en quien lo tiene, y en nadie más', () => {
    gear.wear([has(0, HardGrain), has(1, SlowFire)]);
    const [pot, ...rest] = draw([{}, { x: 80, y: 20 }]);
    expect(rest).toEqual([]);
    expect(pot.name).toMatch(/^gear\.pot/);
    expect(Math.abs(pot.x - 80)).toBeLessThan(12);
    gear.wear([has(0, SlowFire, OakSling), has(1, SlowFire)]);
    expect(names(draw([{}, { x: 80, y: 20 }])).map((name) => name.slice(5, 8))).toEqual(['pot', 'pot', 'sli']);
  });

  it('la honda va a la espalda: solo se ve por delante de quien da la espalda', () => {
    gear.wear([has(0, SlowFire, OakSling)]);
    const over = (aim: number): boolean[] =>
      draw([{}], aim)
        .toSorted((a, b) => (a.name < b.name ? -1 : 1))
        .map(({ isOver }) => isOver);
    expect(over(0)).toEqual([true, false]);
    expect(over(Math.PI / 2)).toEqual([true, false]);
    expect(over(-Math.PI / 2)).toEqual([true, true]);
  });

  it('la carretilla va a la espalda, y mientras la empuja, llena de lo que lleva, por delante o más allá de quien da la espalda', () => {
    gear.wear([has(0, Barrow)]);
    expect(names(draw([{}]))).toEqual(['gear.barrow', 'gear.wheel']);
    const loaded = { loadT: 20, load: Crop.Pumpkin };
    const seen = (aim: number): unknown[] =>
      draw([loaded], aim, { x: 9, y: 9 }).map(({ name, isOver }) => [name, isOver]);
    expect(seen(0)).toEqual([['barrow.pumpkin', true]]);
    expect(seen(Math.PI / 2)).toEqual([['barrow.pumpkinFront', true]]);
    expect(seen(-Math.PI / 2)).toEqual([['barrow.pumpkinBack', false]]);
    expect(draw([{ ...loaded, downed: true }])).toEqual([]);
    // And that of somebody else, as the server says.
    gear.wear([has(0), has(1, Barrow)]);
    expect(names(draw([{}, { ...loaded, x: 80 }]))).toEqual(['barrow.pumpkin']);
    gear.wear([has(0, Barrow)]);
    expect(names(draw([{ ...loaded, loadT: 0 }]))).toEqual(['gear.barrow', 'gear.wheel']);
  });

  it('se gira con quien lo lleva y va adonde va', () => {
    gear.wear([has(0, OakSling)]);
    const [right] = draw([{}], 0),
      [left] = draw([{}], Math.PI),
      [moved] = draw([{}], Math.PI, { x: 50, y: 10 });
    expect([right.flip, left.flip]).toEqual([1, -1]);
    expect([moved.x - left.x, moved.y - left.y]).toEqual([50, 10]);
  });

  it('de quien está en el suelo no se ve, y de quien se ha desconectado, tan apagado como su cuerpo', () => {
    gear.wear([has(0, OakSling), has(1, OakSling)]);
    expect(draw([{ downed: true }, { x: 80, absent: true }])).toMatchObject([{ alpha: 0.35 }]);
    expect(draw([{}, { x: 80 }])).toMatchObject([{ alpha: 1 }, { alpha: 1 }]);
  });

  it('a quien parpadea porque nada le da, le parpadea también lo que lleva o empuja', () => {
    gear.wear([has(0, Barrow)]);
    const alphas = new Set<number>();
    for (let i = 0; i < 12; i++) {
      scene.time += 1 / 60;
      const [pushed] = draw([{ loadT: 20, load: Crop.Corn, invuln: true }]),
        body = scene.layers.crowd.all.find(({ sprite }) => sprite.visible && sprite.alpha === pushed.alpha);
      expect(body).toBeDefined();
      alphas.add(pushed.alpha);
    }
    expect(alphas).toEqual(new Set([0.45, 1]));
  });

  it('lo que empuja tapa lo que lleva colgando delante, y nunca el sombrero', () => {
    gear.wear([{ ...goes(0, Guest.Glutton, Barrow), hat: Feat.Late }]);
    draw([{ loadT: 20, load: Crop.Corn }], Math.PI / 2);
    const depthOf = (name: string): number =>
      scene.layers.crowd.all.find(({ sprite }) =>
        clips.get(name)!.layers.body!.some((frame) => sprite.visible && frame?.texture === sprite.texture),
      )!.depth;
    const [napkin, pushed, hat] = ['guest.napkinFront', 'barrow.cornFront', 'hat.husk'].map(depthOf);
    expect(pushed).toBeGreaterThan(napkin);
    expect(hat).toBeGreaterThan(pushed);
  });

  it('lo que empuja va por el suelo: no sube ni baja con el sombrero', () => {
    gear.wear([has(0, Barrow)]);
    const figure = { hatInto: (at: object) => (Object.assign(at, { x: 4, y: -27 }), true) } as unknown as Figure,
      stance = Object.assign(createStance(), { flip: 1, view: 'side' });
    gear.draw(0, figure, 0, 0, stance, 1, false, Crop.Corn);
    const at = scene.layers.crowd.all.filter(({ sprite }) => sprite.visible).map(({ sprite }) => [sprite.x, sprite.y]);
    gear.draw(0, { hatInto: () => false } as unknown as Figure, 0, 0, stance, 1, false, Crop.Corn);
    expect(at).toEqual(
      scene.layers.crowd.all.filter(({ sprite }) => sprite.visible).map(({ sprite }) => [sprite.x, sprite.y]),
    );
    expect(at.length).toBeGreaterThan(0);
  });

  it('lo que alguien ya llevaba no se vuelve a hacer con cada noticia, y lo que cambia no deja lo de antes', () => {
    const sprites = (): unknown[] => [...scene.layers.bodies.children];
    gear.wear([has(0, OakSling), has(1, SlowFire)]);
    draw([{}, { x: 80 }]);
    const before = sprites();
    gear.wear([has(0, OakSling), has(1, SlowFire)]);
    expect(sprites()).toEqual(before);
    expect(sprites().every((one, i) => one === before[i])).toBe(true);
    // As many as before, but not the same: the pot goes and the sling comes.
    gear.wear([has(0, OakSling), has(1, OakSling)]);
    expect(names(draw([{}, { x: 80 }])).map((name) => name.slice(0, 8))).toEqual(['gear.sli', 'gear.sli']);
  });

  it('acompaña al sombrero mientras lo lleva puesto, y si no, se queda en su sitio', () => {
    gear.wear([has(0, OakSling)]);
    const stance = Object.assign(createStance(), { flip: 1, view: 'side', feet: 0 });
    const worn = (hat: { x: number; y: number } | null): number[] => {
      const body = { hatInto: (at: object) => (hat ? (Object.assign(at, hat), true) : false) } as unknown as Figure;
      gear.draw(0, body, 100, 50, stance, 1, false);
      const [piece] = scene.layers.crowd.all.filter(({ sprite }) => sprite.visible);
      return [piece.sprite.x, piece.sprite.y];
    };
    // Where it is on whoever stands still: 22.5 over their feet.
    const still = worn({ x: 99.5, y: 27.5 });
    expect(still).toEqual(worn(null));
    expect(worn({ x: 102.5, y: 25.5 })).toEqual([still[0] + 3, still[1] - 2]);
    // They hold it, or it lies on the ground.
    expect(worn({ x: 120, y: 27.5 })).toEqual(still);
    expect(worn({ x: 99.5, y: 45 })).toEqual(still);
  });

  it('de quien se va no queda nada en el aire, ni de quien empieza otra partida sin ello', () => {
    gear.wear([has(0), has(1, SlowFire)]);
    expect(draw([{}, { x: 80 }])).toHaveLength(1);
    expect(draw([{}])).toEqual([]);
    const { length } = scene.layers.bodies.children;
    gear.wear([has(0)]);
    expect(scene.layers.bodies.children.length).toBeLessThan(length);
    gear.wear([has(0), has(1)]);
    expect(draw([{}, { x: 80 }])).toEqual([]);
  });
});

describe('lo que lleva quien va con alguien de la posada', () => {
  it.each([
    ['la cantora, su guitarra', Guest.Singer, ['guest.band', 'guest.guitar']],
    ['el arriero, su fardo', Guest.Muleteer, ['guest.load', 'guest.straps']],
  ] as const)('%s, detrás, y la correa, por delante; de espaldas, solo lo de detrás, y tapa', (_, guest, both) => {
    gear.wear([goes(0, guest), has(1)]);
    const seen = (aim: number): string[] => {
      const pieces = draw([{}, { x: 80 }], aim);
      expect(pieces.every(({ x }) => Math.abs(x) < 12)).toBe(true);
      for (const { name, isOver } of pieces)
        expect(isOver).toBe(aim === BACK || name.startsWith('guest.band') || name.startsWith('guest.straps'));
      return names(pieces);
    };
    expect(seen(0)).toEqual(both);
    expect(seen(FRONT)).toEqual(both.map((name) => `${name}Front`));
    const [behind] = [both.find((name) => name === 'guest.guitar' || name === 'guest.load')];
    expect(seen(BACK)).toEqual([`${behind}Back`]);
  });

  it('se vea por donde se vea, algo de ello es del color de quien lo lleva', () => {
    for (const guest of [Guest.Singer, Guest.Muleteer, Guest.Goatherd, Guest.Glutton])
      for (const aim of [0, FRONT, BACK]) {
        gear.wear([has(0), goes(1, guest)]);
        draw([{ x: -80 }, { aim }]);
        const dyed = scene.layers.crowd.all.filter(({ sprite: { visible, texture, tint } }) => {
          if (!visible || tint !== PLAYER_CARDS[1].color) return false;
          for (const [name, { layers }] of clips)
            if (name.startsWith('guest.') && layers.team?.some((frame) => frame?.texture === texture)) return true;
          return false;
        });
        expect(dyed.length).toBeGreaterThan(0);
      }
  });

  it('de lo del taller, con un huésped solo cabe lo último que se tomó', () => {
    const made = (one: RunState['players'][number]): string[] => {
      gear.wear([one]);
      return names(draw([{}])).filter((name) => name.startsWith('gear.'));
    };
    expect(made(goes(0, Guest.Singer, SlowFire, HardGrain, OakSling, HardGrain))).toEqual(['gear.sling']);
    expect(made(goes(0, Guest.Usual, SlowFire, OakSling))).toHaveLength(2);
    // Only the sling hides behind what the other two carry.
    expect(wornBy(goes(0, Guest.Glutton, SlowFire)).at(-1)).toBe(WORN[SlowFire]);
    expect(made(goes(0, Guest.Muleteer))).toEqual([]);
    // Everybody has the wheel, and what is on the back only whoever has nothing else there.
    expect(made(goes(0, Guest.Singer, Upgrade.Barrow))).toEqual(['gear.wheel']);
    expect(made(goes(0, Guest.Usual, Upgrade.Barrow))).toEqual(['gear.barrow', 'gear.wheel']);
    // And the hat is always the last.
    for (const guest of Object.values(Guest)) {
      const { clip, at } = wornBy({ ...goes(0, guest, Upgrade.Barrow), hat: Feat.Late }).at(-1)!;
      expect([clip, at]).toEqual([HATS[Feat.Late].clip, 'hat']);
    }
  });
});

describe('los sombreros', () => {
  const all = Object.values(Feat);
  const only = (pieces: Piece[]): Piece[] => pieces.filter(({ name }) => name.startsWith('hat.'));

  it('cada uno se ve en la cabeza de quien se lo pone, se mire por donde se mire, y en nadie más', () => {
    for (const hat of all)
      for (const aim of [0, FRONT, BACK]) {
        gear.wear([{ ...goes(0, Guest.Singer), hat }, has(1)]);
        const pieces = only(draw([{}, { x: 80 }], aim));
        expect(pieces).toHaveLength(1);
        expect(Math.abs(pieces[0].x)).toBeLessThan(30);
        expect(pieces[0].isOver).toBe(true);
      }
  });

  it('en el suelo se sigue viendo, y lo que llevaba encima no', () => {
    gear.wear([{ ...goes(0, Guest.Glutton), hat: Feat.Asleep }]);
    expect(names(draw([{}]))).toHaveLength(3);
    expect(names(draw([{ downed: true }])).every((name) => name.startsWith('hat.'))).toBe(true);
    expect(draw([{ downed: true }])).toHaveLength(1);
  });

  it('la vida de quien está herido se ve por encima del más alto, y sin sombrero, donde siempre', () => {
    const life = (hat: FeatId | null): number => {
      gear.wear([{ ...has(0, SlowFire), hat }]);
      draw([{ hp: 50 }]);
      const [bar] = scene.layers.fx.children.filter((one) => one.visible && (one as Sprite).tint === 0x7cc254);
      return bar.y;
    };
    const tops = all.flatMap((hat) => {
      gear.wear([{ ...has(0), hat }]);
      return [0, FRONT, BACK].map((aim) => {
        draw([{}], aim);
        const { sprite } = scene.layers.crowd.all.find(
          ({ sprite: one }) =>
            one.visible &&
            [...clips].some(
              ([name, { layers }]) =>
                name.startsWith('hat.') && layers.body?.some((frame) => frame?.texture === one.texture),
            ),
        )!;
        return sprite.y - sprite.anchor.y * sprite.height;
      });
    });
    expect(life(Feat.Journey)).toBeLessThan(Math.min(...tops));
    expect(life(null)).toBe(-22);
  });

  it('no cambia quién es ni lo que hace: lleva lo mismo que sin él', () => {
    const one = goes(0, Guest.Goatherd, SlowFire);
    expect(wornBy({ ...one, hat: Feat.Late })).toEqual([...wornBy(one), HATS[Feat.Late]]);
    expect(wornBy(one)).toHaveLength(3);
  });
});

it('detrás de lo que llevan el cabrero y la golosa, la honda no se enseña de espaldas', () => {
  const sling = (guest: GuestId, aim: number): boolean => {
    gear.wear([goes(0, guest, OakSling)]);
    return draw([{}], aim).some(({ name }) => name.startsWith('gear.sling'));
  };
  for (const guest of [Guest.Goatherd, Guest.Glutton])
    expect([sling(guest, 0), sling(guest, BACK)]).toEqual([true, false]);
  expect(sling(Guest.Singer, BACK)).toBe(true);
});

it('todas las del taller, y ninguna otra, se ven en quien las tiene', () => {
  const crafted = Object.keys(UPGRADES).filter((id) => UPGRADES[Number(id) as UpgradeId].crafted !== undefined);
  expect(Object.keys(WORN).toSorted()).toEqual(crafted.toSorted());
});
