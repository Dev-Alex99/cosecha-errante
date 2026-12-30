import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Btn,
  CROPS,
  Crop,
  Ev,
  PLOTS,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type CropKind,
  type Snapshot,
} from '@ce/shared';
import { CROP_CARDS } from '../src/entities/index.ts';
import { BEAT_SOUNDS, JUST_IN_TIME, SAVED, wakerOf } from '../src/entities/waking.ts';
import { StateSounds } from '../src/sound/states.ts';
import { ROUND, press, standing } from './far-away.ts';
import { RECIPES } from '../src/sound/synth.ts';

const said = vi.hoisted((): { cue: string; from: Record<string, unknown> }[] => []);
const gone = vi.hoisted((): number[] => []);
vi.mock('../src/sound/audio.ts', () => ({
  play: (cue: string, from: Record<string, unknown> = {}) => void said.push({ cue, from }),
  silence: (id: number) => void gone.push(id),
  setScene() {},
  listenFrom() {},
  prepare() {},
}));
beforeEach(() => void (said.length = gone.length = 0));
beforeEach(() => void vi.stubGlobal('document', { hidden: false }));

const see = (w: World): Snapshot => decodeSnapshot(encodeSnapshot(w));

describe('una planta inquieta', () => {
  /** What is heard of the ground, and of which plot, until all of them have woken up or somebody has pulled them out. */
  function listen(plots: { crop: CropKind; left: number }[], saves?: { at: number; plot: number }) {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.enemies = [];
    plots.forEach(({ crop, left }, i) => {
      w.plots[i] = { stage: Stage.Restless, crop, t: CROPS[crop].restless - sec(left), patience: 1 };
    });
    const sounds = new StateSounds();
    const beats: { cue: string; at: number; maker: unknown }[] = [];
    let a = see(w);
    for (let tick = 1; tick <= sec(7); tick++) {
      if (saves && tick === sec(saves.at)) w.plots[saves.plot].stage = Stage.Empty;
      w.step();
      const b = see(w);
      said.length = 0;
      sounds.update({ a, b, t: 1 }, 0);
      for (const { cue, from } of said)
        if (cue.startsWith('waking')) beats.push({ cue, at: tick / 30, maker: from.maker });
      a = b;
    }
    return beats;
  }

  it('late cada vez más deprisa y más fuerte, y acaba tomando aire', () => {
    const beats = listen([{ crop: Crop.Chili, left: 6 }]);
    expect(beats.map(({ cue }) => cue)).toEqual([
      'wakingBeat',
      ...Array(3).fill('wakingRise'),
      ...Array(4).fill('wakingLast'),
      'wakingGather',
    ]);
    const waits = beats.slice(1).map(({ at }, i) => at - beats[i].at);
    expect(waits[0]).toBeGreaterThan(2 * waits.at(-2)!);
    expect(beats.at(-1)!.at).toBeCloseTo(5.3, 0);
  });

  it('cada cultivo llama a su manera, y todo lo que pide tiene su sonido', () => {
    const calls = Object.values(CROP_CARDS).map(({ sounds }) => sounds.restless);
    expect(new Set(calls).size).toBe(CROPS.length);
    const asked = [...calls, ...Object.values(BEAT_SOUNDS), SAVED.sound, JUST_IN_TIME.sound];
    expect(asked.filter((cue) => !(String(cue) in RECIPES))).toEqual([]);
  });

  it('si otra pasa a ser la primera, no late a destiempo: su llamada acaba de sonar', () => {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.enemies = [];
    const patience = 1.5;
    w.plots[0] = {
      stage: Stage.Restless,
      crop: Crop.Corn,
      t: CROPS[Crop.Corn].restless - sec(7.5) / patience,
      patience,
    };
    const sounds = new StateSounds();
    const look = (): string[] => {
      const b = see(w);
      said.length = 0;
      sounds.update({ a: b, b, t: 1 }, 0);
      return said.map(({ cue }) => cue).filter((cue) => cue.startsWith('waking') || cue.startsWith('restless'));
    };
    look();
    w.plots[1] = { stage: Stage.Restless, crop: Crop.Chili, t: 0, patience: 1 };
    expect(look()).toEqual(['restlessChili']);
  });

  it('con varias solo late la primera, y al salvarla se calla y sigue la otra', () => {
    const both = [
      { crop: Crop.Corn, left: 6 },
      { crop: Crop.Pumpkin, left: 3 },
    ];
    const beats = listen(both, { at: 2, plot: 1 });
    expect(new Set(beats.filter(({ at }) => at < 2).map(({ maker }) => maker))).toEqual(new Set([wakerOf(1)]));
    expect(new Set(beats.filter(({ at }) => at > 2).map(({ maker }) => maker))).toEqual(new Set([wakerOf(0)]));
    expect(gone).toContain(wakerOf(1));
  });
});

it('se celebra a quien llega justo a tiempo, una vez y al pulsar; lo de otro se ve, sin decirlo', () => {
  const late = (w: World): void =>
    void Object.assign(w.plots[0], { stage: Stage.Restless, crop: Crop.Corn, t: CROPS[Crop.Corn].restless - sec(1.7) });
  const mine = standing(late);
  press(mine, Btn.Interact);
  expect(mine.shown).toContain(JUST_IN_TIME);
  mine.pass(ROUND);
  expect(mine.shown.filter((act) => act === JUST_IN_TIME)).toHaveLength(1);
  expect(mine.banners).toEqual(['¡Justo a tiempo!']);

  const theirs = standing(late);
  theirs.world.emit(Ev.Harvest, PLOTS[0].x, PLOTS[0].y, Crop.Corn);
  theirs.world.plots[0].stage = Stage.Empty;
  theirs.pass(ROUND);
  expect(theirs.shown).toContain(JUST_IN_TIME);
  expect(theirs.banners).toEqual([]);
});
