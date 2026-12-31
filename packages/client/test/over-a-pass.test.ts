import { expect, it, vi } from 'vitest';
import {
  BEAST,
  Biome,
  DT,
  Leg,
  NIGHT_TICKS,
  Phase,
  World,
  decodeSnapshot,
  encodeSnapshot,
  runState,
  DAY_TICKS,
  type BiomeId,
} from '@ce/shared';
import { BEAST_CLIPS, NEW_LAND } from '../src/entities/beast.ts';
import { GATE, GILT } from '../src/entities/gate.ts';
import { ONWARD, SUN_COMES } from '../src/entities/pass.ts';
import { Beast } from '../src/render/beast.ts';
import type { FrameData } from '../src/render/moment.ts';
import { Pass } from '../src/render/pass.ts';
import { StateSounds } from '../src/sound/states.ts';
import { FRAME, walking } from './walk.ts';

const heard = vi.hoisted((): string[] => []);
vi.mock('../src/sound/audio.ts', () => ({ play: (cue: string) => void heard.push(cue), silence() {}, setScene() {} }));

/** The beast, its land and the rocks of the pass, with a game that nobody attacks. */
function journey() {
  const { scene, scenery, asked } = walking();
  const puffs: number[] = [];
  const clips = new Set<string>();
  const assets = { ...scene.assets };
  scene.assets.clip = (name) => {
    clips.add(name);
    return assets.clip(name);
  };
  scene.fx.puff = (x, _, tint) => {
    if (tint === GILT) puffs.push(x);
  };
  const beast = new Beast(scene, scenery);
  beast.pass = new Pass(scene, beast.mountains, false);
  const sounds = new StateSounds();
  const sail = (): World => {
    const other = new World(1);
    other.addPlayer(0);
    other.start();
    return other;
  };
  let w = sail();
  heard.length = 0;
  /** Draws what there is now, with the news of whether somebody was looking. */
  const look = (anew = false): void => {
    scene.time += DT;
    clips.clear();
    const now = decodeSnapshot(encodeSnapshot(w)),
      { biome, ahead, stretch } = runState(w, 0);
    const comes = ahead === null ? [] : [ahead];
    const f = { a: now, b: now, t: 1, biome, comes, stretch, anew, ghosts: [] } as unknown as FrameData;
    beast.draw(DT, f, FRAME);
    sounds.update(f, 0);
  };
  const live = (seconds: number, looks = true): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      Object.assign(w, { food: 60, beastHp: BEAST.hp, enemies: [] });
      w.step();
      if (looks) look();
    }
  };
  /** The last night of that stretch is over in the next tick. */
  const atThePass = (stretch = 0, biome: BiomeId = Biome.Forest): void => {
    Object.assign(w, { stretch, biome });
    Object.assign(w, {
      leg: stretch === 2 ? Leg.Return : Leg.LastNight,
      distance: BEAST.journey,
      night: true,
      clock: NIGHT_TICKS - 1,
    });
    look(true);
  };
  const calls = (): number => heard.filter((cue) => cue === NEW_LAND.sound).length;
  /** Another game. */
  const again = (): void => {
    w = sail();
    look(true);
  };
  return { now: () => w, again, scene, scenery, asked, puffs, clips, beast, live, look, atThePass, calls };
}

it('al abrirse un paso, la bestia mira el sol y el valle la espera; luego baja a él, y lo llama una vez', () => {
  const { now, scene, scenery, asked, puffs, clips, beast, live, atThePass, calls } = journey();
  atThePass(1, Biome.Ice);
  expect(asked.want).toEqual([Biome.Ice, Biome.Forest]);
  expect([scenery.isOpening, beast.dawns, puffs.length]).toEqual([false, false, 0]);

  live(SUN_COMES);
  expect(now()).toMatchObject({ stretch: 1, leg: Leg.Descent });
  const { ahead } = runState(now(), 0);
  expect(puffs).toEqual(GATE.map(([x]) => expect.closeTo(x, 0)));
  expect([scenery.isOpening, beast.dawns, scenery.crosses]).toEqual([true, true, true]);
  // What there is beyond the village is asked for by now.
  expect(ahead).not.toBeNull();
  expect(asked.want).toEqual([Biome.Forest, ahead]);
  expect(clips).toContain(BEAST_CLIPS.arrive.clip);
  const { crossing } = scenery.lands!;
  const { border } = crossing;
  live(ONWARD.from - SUN_COMES - 0.2);
  expect([crossing.border, calls()]).toEqual([border, 0]);

  live(1);
  expect(crossing.border).toBeLessThan(border);
  expect(clips).not.toContain(BEAST_CLIPS.arrive.clip);
  live(ONWARD.lasts - ONWARD.from);
  expect([scenery.isOpening, beast.dawns, scenery.crosses]).toEqual([false, false, false]);
  expect(crossing.behind).toBe(Biome.Forest);
  expect(asked.tidy).toEqual([scene.time, Biome.Forest, Biome.Forest]);
  // Once each.
  expect([puffs.length, calls()]).toEqual([GATE.length, 1]);

  // They sleep there, and nobody sees how the land changes.
  now().clock = DAY_TICKS - 1;
  const seen: boolean[] = [];
  for (let i = 0; i < 20; i++) {
    live(DT);
    seen.push(scenery.crosses);
  }
  expect(now().leg).toBe(Leg.Road);
  expect(crossing.behind).toBe(ahead);
  expect(seen).not.toContain(true);
});

it('quien no miraba, o entra después, la encuentra andando por la tierra nueva', () => {
  const away = journey();
  away.atThePass();
  away.live(20, false);
  away.look();
  const late = journey();
  late.atThePass();
  late.live(20, false);
  late.look(true);
  for (const { scenery, beast, puffs, calls } of [away, late])
    expect([scenery.isOpening, beast.dawns, puffs.length, calls()]).toEqual([false, false, 0, 0]);
});

it('al volver al menú, o al empezar otra partida, no queda nada del paso', () => {
  const left = journey();
  left.atThePass();
  left.live(SUN_COMES);
  left.clips.clear();
  left.beast.draw(DT, null, FRAME);
  expect([left.scenery.isOpening, left.beast.dawns]).toEqual([false, false]);
  expect(left.scenery.lands!.crossing.left).toBe(Infinity);
  expect(left.clips).not.toContain(BEAST_CLIPS.arrive.clip);

  const won = journey();
  won.atThePass(2);
  won.live(1);
  expect(won.now().phase).toBe(Phase.Won);
  // The next journey starts there, and it is asked for while the results are read.
  expect(won.asked.want).toEqual([won.now().biome, Biome.Forest]);
  expect(won.beast.dawns).toBe(true);
  won.again();
  expect([won.scenery.isOpening, won.beast.dawns, won.puffs.length, won.calls()]).toEqual([false, false, 0, 0]);
});
