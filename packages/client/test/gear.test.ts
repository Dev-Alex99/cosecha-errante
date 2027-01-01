import { Texture, TextureSource, type Sprite } from 'pixi.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  Guest,
  Phase,
  UPGRADES,
  Upgrade,
  World,
  decodeSnapshot,
  encodeSnapshot,
  type GuestId,
  type PlayerView,
  type RunState,
  type UpgradeId,
} from '@ce/shared';
import type { BiomeCard } from '../src/entities/biomes/biome.ts';
import { PLAYER_CARDS } from '../src/entities/player.ts';
import { WORN } from '../src/entities/worn.ts';
import { createStance } from '../src/render/clips.ts';
import type { Figure } from '../src/render/figure.ts';
import { Gear } from '../src/render/gear.ts';
import { Layers, type Scene } from '../src/render/layers.ts';
import { createDeed, type FrameData } from '../src/render/moment.ts';
import { Players } from '../src/render/players.ts';
import { packedClips } from './packed.ts';
import './all-cards.ts';

const clips = packedClips(new TextureSource({ width: 2048, height: 2048 }));
const { SlowFire, OakSling, HardGrain } = Upgrade;
const has = (id: number, ...upgrades: UpgradeId[]): RunState['players'][number] => ({
  id,
  upgrades,
  offer: [],
  vote: null,
  road: null,
  ready: false,
  guest: Guest.Usual,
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
  const mine = { moving: false, dashT: 0, deed: createDeed() };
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
    const name = nameOf(sprite, 'gear.') ?? nameOf(sprite, 'guest.');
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
  const FRONT = Math.PI / 2,
    BACK = -Math.PI / 2;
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
    for (const guest of [Guest.Singer, Guest.Muleteer])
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
    expect(made(goes(0, Guest.Muleteer))).toEqual([]);
  });
});

it('todas las del taller, y ninguna otra, se ven en quien las tiene', () => {
  const crafted = Object.keys(UPGRADES).filter((id) => UPGRADES[Number(id) as UpgradeId].crafted !== undefined);
  expect(Object.keys(WORN).toSorted()).toEqual(crafted.toSorted());
});
