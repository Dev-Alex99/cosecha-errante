import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Btn,
  CROPS,
  Crop,
  Ev,
  PLOTS,
  Phase,
  Stage,
  World,
  decodeSnapshot,
  encodeSnapshot,
  sec,
  type CropKind,
  type Snapshot,
} from '@ce/shared';
import type { Act } from '../src/entities/card.ts';
import { cardOf } from '../src/entities/events.ts';
import { CROP_CARDS } from '../src/entities/index.ts';
import { BEAT_SOUNDS, JUST_IN_TIME, SAVED, wakerOf } from '../src/entities/waking.ts';
import { StateSounds } from '../src/sound/states.ts';
import { ROUND, press, standing, type Far } from './far-away.ts';
import { OF_ONION } from '../src/sound/onion.ts';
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
      w.plots[i] = {
        stage: Stage.Restless,
        crop,
        t: CROPS[crop].restless - sec(left),
        patience: 1,
        compost: false,
        wild: false,
        frozen: false,
      };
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
    // Until it stands up its call is enough.
    expect(beats[0].at).toBeCloseTo(6 - 4.1, 0);
    expect(beats.map(({ cue }) => cue)).toEqual([
      ...Array(3).fill('wakingRise'),
      ...Array(4).fill('wakingLast'),
      'wakingGather',
    ]);
    const waits = beats.slice(1).map(({ at }, i) => at - beats[i].at);
    expect(waits[0]).toBeGreaterThan(1.8 * waits.at(-2)!);
    expect(beats.at(-1)!.at).toBeCloseTo(5.3, 0);
  });

  it('cada cultivo llama a su manera, y todo lo que pide tiene su sonido', () => {
    const calls = Object.values(CROP_CARDS).map(({ sounds }) => sounds.restless);
    expect(new Set(calls).size).toBe(CROPS.length);
    const asked = [...calls, ...Object.values(BEAT_SOUNDS), SAVED.sound, JUST_IN_TIME.sound];
    expect(asked.filter((cue) => !(String(cue) in { ...RECIPES, ...OF_ONION }))).toEqual(['silent']);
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
      compost: false,
      wild: false,
      frozen: false,
    };
    const sounds = new StateSounds();
    const look = (): string[] => {
      const b = see(w);
      said.length = 0;
      sounds.update({ a: b, b, t: 1 }, 0);
      return said.map(({ cue }) => cue).filter((cue) => cue.startsWith('waking') || cue.startsWith('restless'));
    };
    look();
    w.plots[1] = {
      stage: Stage.Restless,
      crop: Crop.Chili,
      t: 0,
      patience: 1,
      compost: false,
      wild: false,
      frozen: false,
    };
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

  /** What is heard of the plants there are, as they are in that phase. */
  function hears(plots: { crop: CropKind; left: number; patience?: number }[]) {
    const w = new World(1);
    w.addPlayer(0);
    w.start();
    w.enemies = [];
    plots.forEach(({ crop, left, patience = 1 }, i) => {
      w.plots[i] = {
        stage: Stage.Restless,
        crop,
        t: CROPS[crop].restless - left / patience,
        patience,
        compost: false,
        wild: false,
        frozen: false,
      };
    });
    const sounds = new StateSounds();
    const look = (): { cue: string; from: Record<string, unknown> }[] => {
      const b = see(w);
      said.length = 0;
      sounds.update({ a: b, b, t: 1 }, 0);
      return said.filter(({ cue }) => cue.startsWith('waking'));
    };
    return { w, sounds, look };
  }

  it('con dos que despiertan a la vez, late una sola de principio a fin', () => {
    const { w, look } = hears([
      { crop: Crop.Corn, left: 180 },
      { crop: Crop.Pumpkin, left: 180, patience: 1.5 },
    ]);
    const makers: unknown[] = [];
    for (let i = 0; i < 175; i++) {
      makers.push(...look().map(({ from }) => from.maker));
      w.step();
    }
    expect(makers).toHaveLength(8);
    expect(new Set(makers).size).toBe(1);
    expect(gone).toEqual([]);
  });

  it('cada latido suena donde está la planta', () => {
    const { w, look } = hears([{ crop: Crop.Corn, left: sec(3.5) }]);
    look();
    w.plots[0].t += sec(0.4);
    expect(look()).toEqual([{ cue: 'wakingRise', from: { ...PLOTS[0], maker: wakerOf(0) } }]);
  });

  it('se calla cuando la partida acaba, aunque el mundo siga', () => {
    for (const phase of [Phase.Won, Phase.Lost, Phase.Lobby]) {
      gone.length = 0;
      const { w, look } = hears([{ crop: Crop.Corn, left: sec(2.3) }]);
      look();
      w.phase = phase;
      w.plots[0].t += sec(0.8);
      expect(look()).toEqual([]);
      expect(gone).toEqual([wakerOf(0)]);
    }
  });

  it('tras una pausa, el aire que tomaba sigue por donde iba', () => {
    const { w, sounds, look } = hears([{ crop: Crop.Corn, left: sec(0.4) }]);
    look();
    expect(look()).toEqual([]);
    sounds.resume();
    const [{ cue, from }] = look();
    expect(cue).toBe('wakingGather');
    expect(from).toMatchObject({ ...PLOTS[0], maker: wakerOf(0) });
    expect(from.late).toBeCloseTo(0.3, 1);
    expect(look()).toEqual([]);
    // A beat is over before anybody misses it.
    w.plots[0].t -= sec(1);
    look();
    sounds.resume();
    expect(look()).toEqual([]);
  });
});

describe('quien llega justo a tiempo', () => {
  /** A plant that wakes up that long after the player has already seen all of the news. */
  const about = (seconds: number) =>
    standing((w) => {
      const crop = Crop.Corn;
      Object.assign(w.plots[0], { stage: Stage.Restless, crop, t: CROPS[crop].restless - sec(seconds) - ROUND });
    });
  const times = (far: Far, act: Act): number => far.shown.filter((one) => one === act).length;

  it('ve la cosecha al pulsar, y se celebra, una vez, cuando el servidor lo confirma', () => {
    const mine = about(1);
    press(mine, Btn.Interact);
    expect(mine.shown).toContain(cardOf({ type: Ev.Harvest, x: 0, y: 0, a: Crop.Corn, target: 0 }));
    expect([times(mine, JUST_IN_TIME), mine.cheers]).toEqual([0, []]);
    mine.pass(ROUND);
    expect([times(mine, JUST_IN_TIME), mine.cheers]).toEqual([1, [PLOTS[0]]]);
    // It would erase what else it says, such as where the next ones come from.
    expect(mine.banners).toEqual([]);
  });

  it('si la planta ya había despertado cuando llegó la tecla, no se celebra nada', () => {
    const mine = about(0.1);
    press(mine, Btn.Interact);
    mine.pass(ROUND);
    expect(mine.world.enemies.length).toBeGreaterThan(0);
    expect([times(mine, JUST_IN_TIME), times(mine, SAVED), mine.cheers]).toEqual([0, 0, []]);
    expect(times(mine, cardOf({ type: Ev.Awaken, x: 0, y: 0, a: Crop.Corn, target: 0 }))).toBe(1);
  });

  it('con tiempo de sobra solo se cierra la tierra, y también lo dice el servidor', () => {
    const mine = about(4);
    press(mine, Btn.Interact);
    expect(times(mine, SAVED)).toBe(0);
    mine.pass(ROUND);
    expect([times(mine, SAVED), times(mine, JUST_IN_TIME), mine.cheers]).toEqual([1, 0, []]);
  });

  it('en otra conexión no se celebra lo que se hizo en la de antes', () => {
    const mine = about(1);
    press(mine, Btn.Interact);
    mine.connect();
    mine.pass(ROUND);
    expect([times(mine, JUST_IN_TIME), mine.cheers]).toEqual([0, []]);
  });

  it('lo de otro se ve, sin decirlo', () => {
    const theirs = about(1);
    theirs.world.emit(Ev.Harvest, PLOTS[0].x, PLOTS[0].y, Crop.Corn);
    theirs.world.plots[0].stage = Stage.Empty;
    theirs.pass(ROUND);
    expect([times(theirs, JUST_IN_TIME), theirs.cheers]).toEqual([1, []]);
  });
});
