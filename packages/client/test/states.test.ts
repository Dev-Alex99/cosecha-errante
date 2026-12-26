import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  CROPS,
  Crop,
  EnemyKind,
  PLOTS,
  Shot,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type Snapshot,
} from '@ce/shared';
import { CROP_CARDS, ENEMY_CARDS, SHOT_CARDS } from '../src/entities/index.ts';
import { PLAYER_CARDS, bearingOf } from '../src/entities/player.ts';
import { StateSounds } from '../src/sound/states.ts';

const heard = vi.hoisted((): string[] => []);
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: string) => void heard.push(cue) }));

/** Every state of these says its own name, so that what is heard is what starts. */
const named = [
  ...Object.values(PLAYER_CARDS).map(({ sounds }) => sounds),
  ENEMY_CARDS[EnemyKind.Tick].sounds,
  CROP_CARDS[Crop.Corn].sounds,
];
const before = named.map((sounds) => ({ ...sounds }));
beforeEach(() => {
  heard.length = 0;
  for (const sounds of named) for (const state of Object.keys(sounds)) Object.assign(sounds, { [state]: state });
});
afterEach(() => named.forEach((sounds, i) => Object.assign(sounds, before[i])));

function alone(): World {
  const w = new World(1);
  w.addPlayer(0);
  w.start();
  w.plots.forEach((plot) => (plot.stage = Stage.Empty));
  return w;
}
const see = (w: World): Snapshot => decodeSnapshot(encodeSnapshot(w));

it('cada estado de un enemigo suena una vez, cuando se ve empezar', () => {
  const w = alone();
  w.spawnEnemy(EnemyKind.Tick, 30, 0);
  Object.assign(w.players.get(0)!.mover, { x: -200, y: 0 });
  const sounds = new StateSounds();
  let a = see(w);
  const lived = ['rest', 'walk'];
  for (let i = 0; i < sec(1.5); i++) {
    const { state } = w.enemies[0];
    w.step();
    const b = see(w);
    const onScreen = [...lived];
    if (w.enemies[0].state !== state) lived.push(w.enemies[0].state);
    sounds.update({ a, b, t: 0 });
    // What has just arrived is not on the screen yet.
    expect(heard).toEqual(onScreen);
    sounds.update({ a, b, t: 1 });
    sounds.update({ a, b, t: 1 });
    expect(heard).toEqual(lived);
    a = b;
  }
  expect(lived).toContain('strike');
});

it('las plantas y los jugadores también, y quien se va y vuelve empieza de nuevo', () => {
  const w = alone();
  const sounds = new StateSounds();
  const update = (): string[] => {
    const b = see(w);
    heard.length = 0;
    sounds.update({ a: b, b, t: 1 });
    return [...heard];
  };
  const plot = w.plots[PLOTS.length - 1];
  expect(update()).toEqual(['rest']);
  Object.assign(plot, { stage: Stage.Growing, crop: Crop.Corn, t: 0 });
  expect(update()).toEqual(['sprout']);
  plot.t = Math.round(CROPS[Crop.Corn].grow * 0.7);
  expect(update()).toEqual(['tall']);
  Object.assign(plot, { stage: Stage.Ripe, crop: Crop.Corn, t: 0 });
  expect(update()).toEqual(['ripe']);
  plot.t = Math.round(CROPS[Crop.Corn].ripe * 0.9);
  expect(update()).toEqual([]);
  plot.stage = Stage.Empty;
  w.players.get(0)!.downed = true;
  expect(update()).toEqual(['down']);
  plot.stage = Stage.Ripe;
  expect(update()).toEqual(['ripe']);
});

it('de quien ya no está no se acuerda, aunque otro lleve luego su número', () => {
  const w = alone();
  w.spawnEnemy(EnemyKind.Tick, 200, 0);
  w.projectiles.push({ id: 900, kind: Shot.Spit, owner: 255, x: 90, y: 0, vx: 0, vy: 0, life: 9, damage: 0 });
  const all = see(w),
    nobody = { ...all, players: [], enemies: new Map(), shots: new Map() };
  const sounds = new StateSounds();
  for (const s of [all, nobody, all]) sounds.update({ a: s, b: s, t: 1 });
  const once = ['rest', 'walk', SHOT_CARDS[Shot.Spit].sound];
  expect(heard).toEqual([...once, ...once]);
});

it('un jugador que esquiva no anda, y uno caído no hace nada más', () => {
  const player = { ...see(alone()).players[0], moving: true };
  expect(bearingOf(player)).toBe('walk');
  expect(bearingOf({ ...player, dashT: 3 })).toBe('dash');
  expect(bearingOf({ ...player, dashT: 3, downed: true })).toBe('down');
});

it('un disparo suena al salir', () => {
  const w = alone();
  const sounds = new StateSounds();
  const kind = Shot.Spit;
  w.projectiles.push({ id: 900, kind, owner: 255, x: 90, y: 0, vx: 0, vy: 0, life: 9, damage: 0 });
  const b = see(w);
  for (let i = 0; i < 3; i++) sounds.update({ a: b, b, t: 1 });
  expect(heard.filter((cue) => cue === SHOT_CARDS[kind].sound)).toHaveLength(1);
});
