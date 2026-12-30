import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CROPS,
  Crop,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type CropKind,
  type Snapshot,
} from '@ce/shared';
import { wakerOf } from '../src/entities/waking.ts';
import { StateSounds } from '../src/sound/states.ts';

const said = vi.hoisted((): { cue: string; from: Record<string, unknown> }[] => []);
const gone = vi.hoisted((): number[] => []);
vi.mock('../src/sound/audio.ts', () => ({
  play: (cue: string, from: Record<string, unknown> = {}) => void said.push({ cue, from }),
  silence: (id: number) => void gone.push(id),
  setScene() {},
}));
beforeEach(() => void (said.length = gone.length = 0));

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
